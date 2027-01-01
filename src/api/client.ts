import { trackRequest } from './slowRequests';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

export type QueryValue = string | number | boolean | null | undefined;

export type RequestOptions = {
  body?: unknown;
  query?: Record<string, QueryValue>;
  idempotencyKey?: string;
  signal?: AbortSignal;
};

export type ApiErrorCode =
  | 'invalid_json'
  | 'validation_error'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'method_not_allowed'
  | 'conflict'
  | 'goal_changed'
  | 'idempotency_conflict'
  | 'insufficient_funds'
  | 'too_many_requests'
  | 'internal_error'
  | (string & {});

/** Сервер ответил ошибкой в формате API. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;

  constructor(status: number, code: ApiErrorCode) {
    super(`API error ${status}: ${code}`);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export type NoResponseReason = 'network' | 'timeout' | 'bad_response';

/** Понятного ответа нет: запрос на запись при этом мог выполниться. */
export class NoResponseError extends Error {
  readonly reason: NoResponseReason;
  readonly status: number | null;

  constructor(reason: NoResponseReason, status: number | null) {
    super(`No response: ${reason}`);
    this.name = 'NoResponseError';
    this.reason = reason;
    this.status = status;
  }
}

export class RequestAbortedError extends Error {
  constructor() {
    super('Request aborted');
    this.name = 'AbortError';
  }
}

type UnauthorizedListener = () => void | Promise<void>;

// Бесплатный сервер может просыпаться около минуты.
export const REQUEST_TIMEOUT_MS = 70_000;

const API_PREFIX = '/api/v1';
const LOGIN_PATH = '/auth/login';

let getToken: (() => string | null) | null = null;
const subscriptions = new Set<{ listener: UnauthorizedListener }>();

export function setTokenGetter(getter: (() => string | null) | null): void {
  getToken = getter;
}

/** Подписка на отказ действующему токену. Возвращает отписку. */
export function onUnauthorized(listener: UnauthorizedListener): () => void {
  const subscription = { listener };
  subscriptions.add(subscription);
  return () => {
    subscriptions.delete(subscription);
  };
}

function notifyUnauthorized() {
  for (const { listener } of [...subscriptions]) {
    try {
      Promise.resolve(listener()).catch(() => {});
    } catch {
      // Сбой подписчика не должен подменить ошибку запроса.
    }
  }
}

function buildUrl(path: string, query: Record<string, QueryValue> = {}): string {
  // Expo подставляет значение при сборке только по буквальному process.env.EXPO_PUBLIC_*.
  const address = (process.env.EXPO_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');
  if (!address) throw new Error('EXPO_PUBLIC_API_URL is not set');

  const pairs: string[] = [];
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`);
  }
  const suffix = pairs.length > 0 ? `?${pairs.join('&')}` : '';
  return `${address}${API_PREFIX}${path}${suffix}`;
}

function buildInit(
  method: HttpMethod,
  { body, idempotencyKey }: RequestOptions,
  token: string | null,
): RequestInit {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (idempotencyKey !== undefined) headers['Idempotency-Key'] = idempotencyKey;

  const init: RequestInit = { method, headers, credentials: 'omit' };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  return init;
}

function parseJson(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

function errorCode(value: unknown): string | null {
  const error = (value as { error?: { code?: unknown } | null } | null)?.error;
  const code = error?.code;
  return typeof code === 'string' && code !== '' ? code : null;
}

/**
 * Единственный вход к API, запрос сам не повторяет. После отправки отклоняется с ApiError,
 * NoResponseError или RequestAbortedError; ошибка настройки или данных бросается до отправки.
 */
export async function request<T = void>(
  method: HttpMethod,
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { query, signal } = options;
  if (signal?.aborted) throw new RequestAbortedError();

  const url = buildUrl(path, query);
  const token = path === LOGIN_PATH ? null : (getToken?.() ?? null);
  const init = buildInit(method, options, token);

  const controller = new AbortController();
  let status: number | null = null;
  let stopError: Error | null = null;
  let rejectStopped: (error: Error) => void;
  const stopped = new Promise<never>((_resolve, reject) => {
    rejectStopped = reject;
  });

  const stop = (error: Error) => {
    if (stopError) return;
    stopError = error;
    controller.abort();
    rejectStopped(error);
  };
  const onAbort = () => stop(new RequestAbortedError());

  // Своя гонка: прерванный fetch не везде отклоняется сразу, а чтение тела может зависнуть.
  const untilStopped = async <R>(work: () => Promise<R>): Promise<R> => {
    try {
      const result = await Promise.race([stopped, work()]);
      if (stopError) throw stopError;
      return result;
    } catch {
      throw stopError ?? new NoResponseError('network', status);
    }
  };

  const timer = setTimeout(() => stop(new NoResponseError('timeout', status)), REQUEST_TIMEOUT_MS);
  signal?.addEventListener('abort', onAbort);
  const done = trackRequest();

  try {
    const response = await untilStopped(() => fetch(url, { ...init, signal: controller.signal }));
    status = response.status;
    if (status === 204) return undefined as T;

    const parsed = parseJson(await untilStopped(() => response.text()));
    if (status >= 200 && status < 300) {
      if (!parsed.ok) throw new NoResponseError('bad_response', status);
      return parsed.value as T;
    }

    const code = parsed.ok ? errorCode(parsed.value) : null;
    if (code === null) throw new NoResponseError('bad_response', status);
    // Токен мог смениться, пока шёл запрос: новый сеанс старый ответ не завершает.
    if (status === 401 && token && getToken?.() === token) notifyUnauthorized();
    throw new ApiError(status, code);
  } finally {
    done();
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}
