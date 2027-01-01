import {
  ApiError,
  NoResponseError,
  onUnauthorized,
  request,
  REQUEST_TIMEOUT_MS,
  RequestAbortedError,
  setTokenGetter,
  type HttpMethod,
  type QueryValue,
} from '@/api/client';

// Типов Node в проекте нет, поэтому нужная функция описана здесь.
const { readFileSync } = jest.requireActual<{
  readFileSync: (path: string, encoding: 'utf8') => string;
}>('node:fs');

const HOST = 'http://host';
const TOKEN = 'TOKEN-SENTINEL';
const PASSWORD = 'PASSWORD-SENTINEL';
const BODY = 'BODY-SENTINEL';
const QUERY = 'QUERY-SENTINEL';
const SERVER_TEXT = 'SERVER-SENTINEL';
const CONSOLE_METHODS = ['log', 'info', 'warn', 'error', 'debug'] as const;
const HTML = `<!doctype html><p>${SERVER_TEXT}</p>`;

const fetchMock = jest.fn<Promise<Response>, [url: string, init: RequestInit]>();
const realFetch = globalThis.fetch;
const realAddress = process.env.EXPO_PUBLIC_API_URL;

let consoleSpies: jest.SpyInstance[];
let unsubscribers: (() => void)[];

const never = () => new Promise<never>(() => {});

function respond(status: number, text: string | (() => Promise<string>)) {
  const read = jest.fn(typeof text === 'string' ? async () => text : text);
  fetchMock.mockResolvedValueOnce({ status, text: read } as unknown as Response);
  return read;
}

function apiError(code: string) {
  return JSON.stringify({ error: { code, message: SERVER_TEXT } });
}

function subscribe(listener: () => void | Promise<void>) {
  const unsubscribe = onUnauthorized(listener);
  unsubscribers.push(unsubscribe);
  return unsubscribe;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

function track(promise: Promise<unknown>) {
  const settled = jest.fn();
  promise.then(settled, settled);
  return settled;
}

const failure = (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(
    () => {
      throw new Error('запрос должен быть отклонён');
    },
    (error: unknown) => error,
  );

const flush = () => jest.advanceTimersByTimeAsync(0);

function lastCall() {
  const [url, init] = fetchMock.mock.calls[fetchMock.mock.calls.length - 1];
  return { url, init, headers: init.headers as Record<string, string> };
}

function expectNoResponse(error: unknown, reason: string, status: number | null) {
  expect(error).toBeInstanceOf(NoResponseError);
  expect(error).not.toBeInstanceOf(ApiError);
  expect(error).toMatchObject({ name: 'NoResponseError', reason, status });
}

function expectAborted(error: unknown) {
  expect(error).toBeInstanceOf(RequestAbortedError);
  expect(error).toMatchObject({ name: 'AbortError' });
}

beforeEach(() => {
  jest.useFakeTimers();
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  process.env.EXPO_PUBLIC_API_URL = HOST;
  setTokenGetter(null);
  unsubscribers = [];
  consoleSpies = CONSOLE_METHODS.map((method) =>
    jest.spyOn(console, method).mockImplementation(() => {}),
  );
});

afterEach(() => {
  const calls = consoleSpies.flatMap((spy) => spy.mock.calls);
  const timers = jest.getTimerCount();
  unsubscribers.forEach((unsubscribe) => unsubscribe());
  jest.restoreAllMocks();
  jest.useRealTimers();
  globalThis.fetch = realFetch;
  if (realAddress === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = realAddress;
  expect(calls).toEqual([]);
  expect(timers).toBe(0);
});

describe('адрес и query', () => {
  it.each(['http://host', 'http://host/', 'http://host//', '  http://host/  '])(
    'адрес %j',
    async (address) => {
      process.env.EXPO_PUBLIC_API_URL = address;
      respond(200, '[]');
      await request('GET', '/categories', { query: { type: 'income' } });
      expect(lastCall().url).toBe('http://host/api/v1/categories?type=income');
    },
  );

  it.each<[name: string, query: Record<string, QueryValue> | undefined, suffix: string]>([
    ['нет query', undefined, ''],
    ['пустой query', {}, ''],
    ['только пропускаемые значения', { a: undefined, b: null, c: '' }, ''],
    [
      '0 и false передаются',
      { offset: 0, x: undefined, archived: false },
      '?offset=0&archived=false',
    ],
    [
      'пробел, & и кириллица',
      { 'a b': 'x y&z', q: 'Еда' },
      '?a%20b=x%20y%26z&q=%D0%95%D0%B4%D0%B0',
    ],
  ])('%s', async (_name, query, suffix) => {
    respond(200, '[]');
    await request('GET', '/categories', { query });
    expect(lastCall().url).toBe(`http://host/api/v1/categories${suffix}`);
  });

  it.each([undefined, '', '   ', '/'])('без адреса (%j) не вызывает fetch', async (address) => {
    if (address === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = address;
    await expect(request('GET', '/categories')).rejects.toThrow(
      new Error('EXPO_PUBLIC_API_URL is not set'),
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('метод, тело и заголовки', () => {
  it.each<HttpMethod>(['GET', 'POST', 'PUT', 'DELETE'])('%s без параметров', async (method) => {
    respond(204, '');
    await request(method, '/goals/1');
    const { init, headers } = lastCall();
    expect(init.method).toBe(method);
    expect(init.credentials).toBe('omit');
    expect(init).not.toHaveProperty('body');
    expect(headers).toEqual({});
  });

  it('передаёт тело и ключ идемпотентности', async () => {
    respond(201, '{}');
    const body = { amount_cents: 4270, note: 'Еда' };
    await request('POST', '/transactions', { body, idempotencyKey: 'key-1' });
    const { init, headers } = lastCall();
    expect(init.body).toBe(JSON.stringify(body));
    expect(headers).toEqual({ 'Content-Type': 'application/json', 'Idempotency-Key': 'key-1' });
  });

  it.each([null, 0, false, ''])('тело %j тоже передаётся', async (body) => {
    respond(200, '{}');
    await request('PUT', '/goals/1', { body });
    expect(lastCall().init.body).toBe(JSON.stringify(body));
    expect(lastCall().headers).toEqual({ 'Content-Type': 'application/json' });
  });
});

describe('токен', () => {
  it('берёт токен из функции один раз на запрос, новое значение действует на следующий', async () => {
    const getter = jest.fn<string | null, []>().mockReturnValue('one');
    setTokenGetter(getter);
    respond(200, '{}');
    await request('GET', '/auth/me');
    expect(lastCall().headers.Authorization).toBe('Bearer one');
    expect(getter).toHaveBeenCalledTimes(1);

    getter.mockReturnValue('two');
    respond(200, '{}');
    await request('GET', '/auth/me');
    expect(lastCall().headers.Authorization).toBe('Bearer two');
  });

  it.each([null, ''])('при значении %j заголовка нет', async (token) => {
    setTokenGetter(() => token);
    respond(200, '{}');
    await request('GET', '/auth/me');
    expect(lastCall().headers).not.toHaveProperty('Authorization');
  });

  it('при входе заголовка нет', async () => {
    setTokenGetter(() => TOKEN);
    respond(200, '{}');
    await request('POST', '/auth/login', { body: {} });
    expect(lastCall().headers).not.toHaveProperty('Authorization');
  });

  it('клиент не импортирует хранилище и не пишет в консоль', () => {
    const source = readFileSync('src/api/client.ts', 'utf8');
    expect(source).not.toMatch(/lib\/storage|expo-secure-store/);
    expect(source).not.toMatch(/console/);
  });
});

describe('ответы', () => {
  it.each([200, 201])('%d возвращает JSON с незнакомыми полями', async (status) => {
    respond(status, '{"id":1,"unknown":{"a":[null]}}');
    expect(await request<unknown>('GET', '/goals')).toEqual({ id: 1, unknown: { a: [null] } });
  });

  it('204 не читает тело', async () => {
    const text = respond(204, HTML);
    expect(await request('DELETE', '/goals/1')).toBeUndefined();
    expect(text).not.toHaveBeenCalled();
  });

  it.each<[status: number, code: string]>([
    [400, 'validation_error'],
    [401, 'unauthorized'],
    [409, 'conflict'],
    [409, 'insufficient_funds'],
    [409, 'idempotency_conflict'],
    [429, 'too_many_requests'],
    [500, 'internal_error'],
    [418, 'brand_new_code'],
  ])('%d %s — ошибка API', async (status, code) => {
    respond(status, apiError(code));
    const error = await failure(request('GET', '/goals'));
    expect(error).toBeInstanceOf(ApiError);
    expect(error).not.toBeInstanceOf(NoResponseError);
    expect(error).toMatchObject({ name: 'ApiError', status, code });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each<[name: string, status: number, text: string]>([
    ['HTML', 200, HTML],
    ['пустое тело', 200, ''],
    ['битый JSON', 200, '{"id":'],
    ['пустое тело', 201, ''],
    ['HTML', 502, HTML],
    ['пустое тело', 500, ''],
    ['битый JSON', 500, '{"error":'],
    ['другая форма', 500, '{"message":"x"}'],
    ['null', 500, 'null'],
    ['error: null', 500, '{"error":null}'],
    ['error строкой', 500, '{"error":"internal_error"}'],
    ['пустой code', 500, '{"error":{"code":""}}'],
    ['code числом', 500, '{"error":{"code":500}}'],
    ['HTML', 401, HTML],
  ])('%s при %d — нет ответа', async (_name, status, text) => {
    respond(status, text);
    expectNoResponse(await failure(request('GET', '/goals')), 'bad_response', status);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('отклонённый fetch — нет сети', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError(SERVER_TEXT));
    expectNoResponse(await failure(request('GET', '/goals')), 'network', null);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([200, 401])('обрыв при чтении тела ответа %d — нет сети', async (status) => {
    const listener = jest.fn();
    setTokenGetter(() => TOKEN);
    subscribe(listener);
    respond(status, () => Promise.reject(new TypeError(SERVER_TEXT)));
    expectNoResponse(await failure(request('GET', '/goals')), 'network', status);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(listener).not.toHaveBeenCalled();
  });

  it('AbortError от самого fetch не считается отменой', async () => {
    fetchMock.mockRejectedValueOnce(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
    expectNoResponse(await failure(request('GET', '/goals')), 'network', null);
  });
});

describe('таймаут', () => {
  it('равен 70 секундам', () => {
    expect(REQUEST_TIMEOUT_MS).toBe(70_000);
  });

  it.each<[name: string, status: number | null]>([
    ['заголовков', null],
    ['тела', 200],
  ])('ожидание %s', async (_name, status) => {
    if (status === null) fetchMock.mockImplementationOnce(never);
    else respond(status, never);
    const promise = request('GET', '/goals');
    const settled = track(promise);

    await jest.advanceTimersByTimeAsync(69_999);
    expect(settled).not.toHaveBeenCalled();
    expect(lastCall().init.signal?.aborted).toBe(false);

    await jest.advanceTimersByTimeAsync(1);
    expect(settled).toHaveBeenCalledTimes(1);
    expectNoResponse(await failure(promise), 'timeout', status);
    expect(lastCall().init.signal?.aborted).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('отмена', () => {
  it('до вызова: ни fetch, ни таймера', async () => {
    const controller = new AbortController();
    controller.abort();
    const promise = request('GET', '/goals', { signal: controller.signal });
    expect(jest.getTimerCount()).toBe(0);
    expectAborted(await failure(promise));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['fetch', 'чтения тела'])('во время %s', async (stage) => {
    if (stage === 'fetch') fetchMock.mockImplementationOnce(never);
    else respond(200, never);
    const controller = new AbortController();
    const promise = request('GET', '/goals', { signal: controller.signal });
    const settled = track(promise);
    await flush();
    expect(settled).not.toHaveBeenCalled();
    expect(lastCall().init.signal).not.toBe(controller.signal);

    controller.abort();
    expect(lastCall().init.signal?.aborted).toBe(true);
    expectAborted(await failure(promise));
  });

  it('причина не зависит от ошибки, с которой прервался fetch', async () => {
    fetchMock.mockImplementationOnce(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new TypeError('Failed to fetch')));
        }),
    );
    const controller = new AbortController();
    const promise = request('GET', '/goals', { signal: controller.signal });
    controller.abort();
    expectAborted(await failure(promise));
  });

  it('после таймаута причину не меняет', async () => {
    fetchMock.mockImplementationOnce(never);
    const controller = new AbortController();
    const promise = request('GET', '/goals', { signal: controller.signal });
    const result = failure(promise);
    jest.advanceTimersByTime(REQUEST_TIMEOUT_MS);
    controller.abort();
    expectNoResponse(await result, 'timeout', null);
  });

  it('таймаут после отмены причину не меняет', async () => {
    fetchMock.mockImplementationOnce(never);
    const controller = new AbortController();
    const result = failure(request('GET', '/goals', { signal: controller.signal }));
    controller.abort();
    jest.advanceTimersByTime(REQUEST_TIMEOUT_MS);
    expectAborted(await result);
  });

  it.each(['fetch', 'чтения тела'])('поздняя ошибка %s не остаётся необработанной', async (stage) => {
    const late = deferred<never>();
    if (stage === 'fetch') fetchMock.mockReturnValueOnce(late.promise);
    else respond(200, () => late.promise);
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);
    try {
      const controller = new AbortController();
      const result = failure(request('GET', '/goals', { signal: controller.signal }));
      await flush();
      controller.abort();
      expectAborted(await result);
      late.reject(new Error('late'));
      jest.useRealTimers();
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.removeListener('unhandledRejection', unhandled);
      jest.useFakeTimers();
    }
  });
});

describe('очистка', () => {
  it.each<[name: string, prepare: () => void, act: (controller: AbortController) => void]>([
    ['успеха', () => respond(200, '{}'), () => {}],
    ['204', () => respond(204, ''), () => {}],
    ['ошибки API', () => respond(500, apiError('internal_error')), () => {}],
    ['обрыва', () => fetchMock.mockRejectedValueOnce(new Error('x')), () => {}],
    ['отмены', () => fetchMock.mockImplementationOnce(never), (controller) => controller.abort()],
    [
      'таймаута',
      () => fetchMock.mockImplementationOnce(never),
      () => jest.advanceTimersByTime(REQUEST_TIMEOUT_MS),
    ],
  ])('после %s нет таймера и слушателя', async (_name, prepare, act) => {
    prepare();
    const controller = new AbortController();
    const add = jest.spyOn(controller.signal, 'addEventListener');
    const remove = jest.spyOn(controller.signal, 'removeEventListener');
    const promise = request('GET', '/goals', { signal: controller.signal });
    const settled = track(promise);
    // Тайм-аут и признак медленного ответа.
    expect(jest.getTimerCount()).toBe(2);
    act(controller);
    await flush();
    expect(settled).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
    expect(add).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove.mock.calls[0].slice(0, 2)).toEqual(add.mock.calls[0].slice(0, 2));
  });
});

describe('подписка на 401', () => {
  let listener: jest.Mock<void, []>;
  let token: string | null;

  beforeEach(() => {
    listener = jest.fn();
    token = TOKEN;
    setTokenGetter(() => token);
    subscribe(listener);
  });

  it('вызывается до отклонения промиса', async () => {
    const order: string[] = [];
    listener.mockImplementation(() => void order.push('listener'));
    respond(401, apiError('unauthorized'));
    const error = await failure(request('GET', '/auth/me')).finally(() => order.push('rejected'));
    expect(error).toMatchObject({ status: 401, code: 'unauthorized' });
    expect(order).toEqual(['listener', 'rejected']);
  });

  it('не вызывается при других статусах', async () => {
    respond(403, apiError('unauthorized'));
    await failure(request('GET', '/auth/me'));
    expect(listener).not.toHaveBeenCalled();
  });

  it('не вызывается при входе', async () => {
    respond(401, apiError('unauthorized'));
    expect(await failure(request('POST', '/auth/login'))).toBeInstanceOf(ApiError);
    expect(listener).not.toHaveBeenCalled();
  });

  it('не вызывается без токена', async () => {
    token = null;
    respond(401, apiError('unauthorized'));
    expect(await failure(request('GET', '/auth/me'))).toBeInstanceOf(ApiError);
    expect(listener).not.toHaveBeenCalled();
  });

  it.each(['new-token', null])('не вызывается, если токен сменился на %j', async (next) => {
    const answer = deferred<string>();
    respond(401, () => answer.promise);
    const result = failure(request('GET', '/auth/me'));
    await flush();
    token = next;
    answer.resolve(apiError('unauthorized'));
    expect(await result).toBeInstanceOf(ApiError);
    expect(listener).not.toHaveBeenCalled();
  });

  it('не вызывается при 401 не в формате API', async () => {
    respond(401, HTML);
    expectNoResponse(await failure(request('GET', '/auth/me')), 'bad_response', 401);
    expect(listener).not.toHaveBeenCalled();
  });

  it.each(['сразу после ответа', 'до ответа'])('не вызывается при отмене %s', async (moment) => {
    const answer = deferred<string>();
    respond(401, () => answer.promise);
    const controller = new AbortController();
    const result = failure(request('GET', '/auth/me', { signal: controller.signal }));
    await flush();
    if (moment === 'до ответа') controller.abort();
    answer.resolve(apiError('unauthorized'));
    controller.abort();
    expectAborted(await result);
    await flush();
    expect(listener).not.toHaveBeenCalled();
  });

  it('не вызывается после отписки, повторная отписка безопасна', async () => {
    const second = jest.fn();
    const unsubscribe = subscribe(second);
    unsubscribe();
    unsubscribe();
    respond(401, apiError('unauthorized'));
    await failure(request('GET', '/auth/me'));
    expect(second).not.toHaveBeenCalled();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('отписка снимает только свою подписку той же функции', async () => {
    subscribe(listener)();
    respond(401, apiError('unauthorized'));
    await failure(request('GET', '/auth/me'));
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it.each<[name: string, broken: () => void | Promise<void>]>([
    [
      'бросающий',
      () => {
        throw new Error('listener');
      },
    ],
    ['отклоняющий', () => Promise.reject(new Error('listener'))],
  ])('%s подписчик не мешает остальным', async (_name, broken) => {
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);
    try {
      const last = jest.fn();
      subscribe(broken);
      subscribe(last);
      respond(401, apiError('unauthorized'));
      const error = await failure(request('GET', '/auth/me'));
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ status: 401, code: 'unauthorized' });
      expect(last).toHaveBeenCalledTimes(1);
      jest.useRealTimers();
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.removeListener('unhandledRejection', unhandled);
      jest.useFakeTimers();
    }
  });
});

describe('секреты не попадают в ошибки', () => {
  it.each<[name: string, prepare: () => void, stop: (controller: AbortController) => void]>([
    ['ошибка API', () => respond(401, apiError('unauthorized')), () => {}],
    ['HTML', () => respond(502, HTML), () => {}],
    ['битый JSON', () => respond(200, `{"a":${SERVER_TEXT}`), () => {}],
    ['нет сети', () => fetchMock.mockRejectedValueOnce(new Error(`${TOKEN} ${SERVER_TEXT}`)), () => {}],
    ['обрыв тела', () => respond(200, () => Promise.reject(new Error(SERVER_TEXT))), () => {}],
    [
      'таймаут',
      () => fetchMock.mockImplementationOnce(never),
      () => jest.advanceTimersByTime(REQUEST_TIMEOUT_MS),
    ],
    ['отмена', () => fetchMock.mockImplementationOnce(never), (controller) => controller.abort()],
  ])('%s', async (_name, prepare, stop) => {
    setTokenGetter(() => TOKEN);
    prepare();
    const controller = new AbortController();
    const result = failure(
      request('POST', '/transactions', {
        body: { password: PASSWORD, note: BODY },
        query: { q: QUERY },
        signal: controller.signal,
      }),
    );
    stop(controller);
    const error = await result;
    expect(error).toBeInstanceOf(Error);

    const fields = Object.getOwnPropertyNames(error).map((key) =>
      String((error as Record<string, unknown>)[key]),
    );
    const dump = [String(error), JSON.stringify(error), ...fields].join('\n');
    expect(dump).not.toMatch(/SENTINEL/);
    expect(error).not.toHaveProperty('cause');
  });
});
