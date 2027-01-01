import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { act, useEffect } from 'react';
import { createRoot } from 'test-renderer';

import { ApiError, NoResponseError, REQUEST_TIMEOUT_MS, RequestAbortedError } from '@/api/client';
import * as client from '@/api/client';
import { invalidateAfter } from '@/api/invalidate';
import {
  findPendingOperation,
  forgetPendingOperation,
  NotSentError,
  resetMoneyState,
  useMoneyMutation,
  type MoneyState,
} from '@/api/useMoneyMutation';
import type { MoneyInput, MoneyKind } from '@/lib/pendingOperation';
import type { PendingOperation } from '@/lib/pendingOperationStorage';
import { pendingOperationKey, STORAGE_KEYS } from '@/lib/storageKeys';

jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));
const mockReturned = new Set<() => void>();
jest.mock('@/lib/pageReturn', () => ({
  onPageReturn: (listener: () => void) => {
    mockReturned.add(listener);
    return () => mockReturned.delete(listener);
  },
}));
jest.mock('@/api/invalidate', () => ({ invalidateAfter: jest.fn() }));

// Типов Node в проекте нет, поэтому нужная функция описана здесь.
const { readFileSync } = jest.requireActual<{
  readFileSync: (path: string, encoding: 'utf8') => string;
}>('node:fs');

const NOW = 1798718400000;
const MAX_AGE = 47 * 60 * 60 * 1000;
const SKEW = 5 * 60 * 1000;
const KEY = pendingOperationKey(1);
const KEY2 = pendingOperationKey(2);
const COMMON = STORAGE_KEYS.pendingOperation;
const SECRET = 'SECRET-SENTINEL';
const RESULT = { id: 5 };
const CONSOLE_METHODS = ['log', 'info', 'warn', 'error', 'debug'] as const;

const secureStore = jest.mocked(SecureStore);
const randomUUID = jest.mocked(Crypto.randomUUID);
const invalidate = jest.mocked(invalidateAfter);
const fetchMock = jest.fn<Promise<Response>, [url: string, init: RequestInit]>();
const realFetch = globalThis.fetch;
const realAddress = process.env.EXPO_PUBLIC_API_URL;

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const DEPOSIT: MoneyInput<'savingsDeposit'> = { body: { amount_cents: 30000, note: SECRET } };
const OPENING: MoneyInput<'openingBalance'> = { body: { amount_cents: 50000 } };

const deposit = {
  kind: 'savingsDeposit',
  key: 'aaaaaaaa-0000-4000-8000-000000000001',
  profileId: 1,
  createdAt: NOW - 1000,
  body: { note: SECRET, amount_cents: 777 },
} satisfies PendingOperation;

let entries: Map<string, string>;
/** Что лежало в хранилище в момент каждого запроса. */
let storedAtFetch: (string | undefined)[];
let consoleSpies: jest.SpyInstance[];
let unmounts: (() => Promise<void>)[];

type Hook<K extends MoneyKind> = ReturnType<typeof useMoneyMutation<K>>;

const flush = () => act(async () => void (await jest.advanceTimersByTimeAsync(0)));

async function show<K extends MoneyKind>(kind: K, profileId: number | null = 1) {
  const seen: Hook<K>[] = [];
  function Probe({ profile }: { profile: number | null }) {
    const hook = useMoneyMutation(kind, profile);
    useEffect(() => {
      seen.push(hook);
    });
    return null;
  }
  const root = createRoot();
  let mounted = true;
  const view = {
    seen,
    get now() {
      return seen[seen.length - 1];
    },
    setProfile: async (profile: number | null) => {
      await act(async () => root.render(<Probe profile={profile} />));
      await flush();
    },
    unmount: async () => {
      if (mounted) await act(async () => root.unmount());
      mounted = false;
    },
  };
  unmounts.push(view.unmount);
  await view.setProfile(profileId);
  return view;
}

async function restart() {
  for (const unmount of unmounts.splice(0)) await unmount();
  resetMoneyState();
}

/** Ждёт исход вызова вместе с перерисовкой. */
async function run<T>(call: () => Promise<T>): Promise<T> {
  let result!: T;
  await act(async () => {
    result = await call();
  });
  return result;
}

/** Начинает вызов и не ждёт его исхода. */
function begin<T>(call: () => Promise<T>): Promise<T> {
  let result!: Promise<T>;
  act(() => {
    result = call();
  });
  return result;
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

const response = (status: number, text = JSON.stringify(RESULT)) =>
  ({ status, text: async () => text }) as unknown as Response;

const refusal = (status: number, code: string) =>
  response(status, JSON.stringify({ error: { code, message: SECRET } }));

type Reply = () => Promise<Response>;
const answer =
  (value: Response): Reply =>
  async () =>
    value;
const offline: Reply = async () => {
  throw new TypeError('Network request failed');
};

function replyOnce(reply: Reply) {
  fetchMock.mockImplementationOnce(async () => {
    storedAtFetch.push(entries.get(KEY));
    return reply();
  });
}

function sent(index: number) {
  const [url, init] = fetchMock.mock.calls[index];
  const headers = init.headers as Record<string, string>;
  return { url, method: init.method, key: headers['Idempotency-Key'], body: init.body };
}

const stored = (): PendingOperation => JSON.parse(entries.get(KEY) ?? 'null');
const put = (operation: Omit<PendingOperation, 'body' | 'kind'> & { kind: string; body: object }) =>
  entries.set(pendingOperationKey(operation.profileId), JSON.stringify(operation));

function expectNotSent(state: MoneyState, reason: string) {
  expect(state).toMatchObject({ status: 'failed', data: null, error: { reason } });
  expect(state.error).toBeInstanceOf(NotSentError);
}

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  resetMoneyState();
  entries = new Map();
  storedAtFetch = [];
  unmounts = [];
  let count = 0;
  randomUUID.mockReset().mockImplementation(() => uuid(++count));
  invalidate.mockReset().mockResolvedValue(undefined);
  secureStore.getItemAsync.mockReset().mockImplementation(async (key) => entries.get(key) ?? null);
  secureStore.setItemAsync.mockReset().mockImplementation(async (key, value) => {
    entries.set(key, value);
  });
  secureStore.deleteItemAsync.mockReset().mockImplementation(async (key) => {
    entries.delete(key);
  });
  fetchMock.mockReset().mockImplementation(async () => {
    storedAtFetch.push(entries.get(KEY));
    return response(201);
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  process.env.EXPO_PUBLIC_API_URL = 'http://host';
  consoleSpies = CONSOLE_METHODS.map((method) =>
    jest.spyOn(console, method).mockImplementation(() => {}),
  );
});

afterEach(async () => {
  await restart();
  const calls = consoleSpies.flatMap((spy) => spy.mock.calls);
  jest.restoreAllMocks();
  jest.useRealTimers();
  globalThis.fetch = realFetch;
  if (realAddress === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = realAddress;
  expect(calls).toEqual([]);
});

describe('отправка', () => {
  const dated = { amount_cents: 4270, category_id: 3, date: '2026-12-30', note: SECRET };

  test.each<[MoneyKind, string, MoneyInput<MoneyKind>]>([
    ['transaction', '/transactions', { body: { ...dated, type: 'expense' } }],
    ['savingsDeposit', '/savings/deposit', DEPOSIT],
    ['savingsSpend', '/savings/spend', { body: dated }],
    [
      'goalDeposit',
      '/goals/7/deposit',
      { goalId: 7, body: { amount_cents: 20000 } } as MoneyInput<'goalDeposit'>,
    ],
    ['openingBalance', '/balances/opening', OPENING],
  ])('AC1. %s: запись сохранена до запроса', async (kind, path, input) => {
    const view = await show(kind);
    await run(() => view.now.submit(input));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const record = JSON.parse(storedAtFetch[0] ?? 'null');
    expect(record).toEqual({ ...input, kind, key: uuid(1), profileId: 1, createdAt: NOW });
    expect(sent(0)).toEqual({
      url: `http://host/api/v1${path}`,
      method: 'POST',
      key: record.key,
      body: JSON.stringify(record.body),
    });
  });

  test.each([200, 201])('AC2. ответ %d: sending, затем done без записи', async (status) => {
    const reply = deferred<Response>();
    replyOnce(() => reply.promise);
    const view = await show('savingsDeposit');
    expect(view.now).toMatchObject({ status: 'idle', operation: null, error: null, data: null });

    const result = begin(() => view.now.submit(DEPOSIT));
    await flush();
    expect(view.now).toMatchObject({ status: 'sending', operation: stored() });

    reply.resolve(response(status));
    await run(() => result);
    expect(view.now).toMatchObject({ status: 'done', data: RESULT, error: null });
    expect(await result).toMatchObject({ status: 'done', data: RESULT });
    expect(entries.has(KEY)).toBe(false);
  });

  test.each([
    [400, 'validation_error'],
    [404, 'not_found'],
    [409, 'conflict'],
    [409, 'insufficient_funds'],
  ])('AC3. отказ %d %s: failed, запись удалена', async (status, code) => {
    replyOnce(answer(refusal(status, code)));
    const view = await show('savingsDeposit');
    const result = await run(() => view.now.submit(DEPOSIT));

    expect(result.error).toBeInstanceOf(ApiError);
    expect(result).toMatchObject({ status: 'failed', error: { status, code } });
    expect(view.now).toMatchObject({ status: 'failed', error: { status, code } });
    expect(entries.has(KEY)).toBe(false);
  });

  test('после отказа и после успеха новая операция идёт с новым ключом', async () => {
    replyOnce(answer(refusal(409, 'insufficient_funds')));
    const view = await show('savingsDeposit');
    for (let i = 0; i < 3; i++) await run(() => view.now.submit(DEPOSIT));
    expect([0, 1, 2].map((i) => sent(i).key)).toEqual([uuid(1), uuid(2), uuid(3)]);
    expect(view.now.status).toBe('done');
  });

  test('новую операцию можно отправить прямо из эффекта, увидевшего done', async () => {
    let again: Promise<MoneyState> | null = null;
    function Screen() {
      const { status, submit } = useMoneyMutation('savingsDeposit', 1);
      useEffect(() => {
        if (status === 'done') again ??= submit(DEPOSIT);
      }, [status, submit]);
      useEffect(() => void submit(DEPOSIT), [submit]);
      return null;
    }
    const root = createRoot();
    await act(async () => root.render(<Screen />));
    await flush();
    expect(await again).toMatchObject({ status: 'done' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await act(async () => root.unmount());
  });
});

const NO_ANSWER: [string, Reply, object][] = [
  ['500', answer(refusal(500, 'internal_error')), { status: 500 }],
  ['502', answer(refusal(502, 'bad_gateway')), { status: 502 }],
  ['408', answer(refusal(408, 'request_timeout')), { status: 408 }],
  ['429', answer(refusal(429, 'too_many_requests')), { status: 429 }],
  ['сеть', offline, { reason: 'network' }],
  ['HTML при 404', answer(response(404, '<html>')), { reason: 'bad_response', status: 404 }],
  ['HTML при 200', answer(response(200, '<html>')), { reason: 'bad_response', status: 200 }],
];

describe('нет ответа', () => {
  test.each(NO_ANSWER)('AC4. %s: noResponse, запись не изменилась', async (_name, reply, error) => {
    replyOnce(reply);
    const view = await show('savingsDeposit');
    const result = await run(() => view.now.submit(DEPOSIT));

    expect(result).toMatchObject({ status: 'noResponse', error });
    expect(view.now).toMatchObject({ status: 'noResponse', error, operation: stored() });
    expect(entries.get(KEY)).toBe(storedAtFetch[0]);
    expect(entries.has(KEY)).toBe(true);
  });

  test('429 после записи на сервере: повтор с тем же ключом и телом', async () => {
    replyOnce(answer(refusal(429, 'too_many_requests')));
    const view = await show('savingsDeposit');
    await run(() => view.now.submit(DEPOSIT));
    const state = await run(() => view.now.retry());
    expect(state.status).toBe('done');
    expect(sent(1)).toEqual(sent(0));
  });

  test('AC4. таймаут', async () => {
    replyOnce(() => new Promise(() => {}));
    const view = await show('savingsDeposit');
    await act(async () => void view.now.submit(DEPOSIT));
    await act(async () => void (await jest.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS)));
    expect(view.now).toMatchObject({ status: 'noResponse', error: { reason: 'timeout' } });
    expect(view.now.error).toBeInstanceOf(NoResponseError);
    expect(entries.get(KEY)).toBe(storedAtFetch[0]);
  });

  test.each([
    ['RequestAbortedError', new RequestAbortedError()],
    ['другое исключение', new Error('x')],
    ['не Error', 'x'],
  ])('AC4. %s', async (_name, reason) => {
    jest.spyOn(client, 'request').mockRejectedValueOnce(reason);
    const view = await show('savingsDeposit');
    await run(() => view.now.submit(DEPOSIT));
    expect(view.now.status).toBe('noResponse');
    expect(view.now.error).toBeInstanceOf(Error);
    expect(stored()).toMatchObject({ key: uuid(1) });
  });

  test('повтор с 409 idempotency_conflict: исход неизвестен, запись остаётся до discard', async () => {
    replyOnce(offline);
    replyOnce(answer(refusal(409, 'idempotency_conflict')));
    const view = await show('savingsDeposit');
    await run(() => view.now.submit(DEPOSIT));
    const record = entries.get(KEY);

    const result = await run(() => view.now.retry());
    expect(result).toMatchObject({
      status: 'noResponse',
      error: { status: 409, code: 'idempotency_conflict' },
    });
    expect(entries.get(KEY)).toBe(record);

    expect(await run(() => view.now.submit(DEPOSIT))).toMatchObject({
      error: { reason: 'pending' },
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    expect(await run(() => view.now.discard())).toBe(true);
    expect(entries.has(KEY)).toBe(false);
  });

  test('AC5. повтор: те же путь, ключ и тело; 200 завершает операцию', async () => {
    replyOnce(offline);
    replyOnce(offline);
    replyOnce(answer(response(200)));
    const view = await show('goalDeposit');
    await run(() => view.now.submit({ goalId: 7, body: { note: SECRET, amount_cents: 1 } }));
    const record = entries.get(KEY);

    jest.setSystemTime(NOW + 60_000);
    expect(await run(() => view.now.retry())).toMatchObject({ status: 'noResponse' });
    expect(entries.get(KEY)).toBe(record);
    expect(await run(() => view.now.retry())).toMatchObject({ status: 'done', data: RESULT });

    expect(sent(1)).toEqual(sent(0));
    expect(sent(2)).toEqual(sent(0));
    expect(entries.has(KEY)).toBe(false);
    expect(randomUUID).toHaveBeenCalledTimes(1);
  });

  test('отказ на повторе: failed, запись удалена', async () => {
    put(deposit);
    replyOnce(answer(refusal(409, 'insufficient_funds')));
    const view = await show('savingsDeposit');
    await run(() => view.now.retry());
    expect(view.now).toMatchObject({ status: 'failed', error: { code: 'insufficient_funds' } });
    expect(entries.has(KEY)).toBe(false);
  });

  test('AC6. обрыв, перезапуск, повтор: ключ и тело не изменились', async () => {
    replyOnce(offline);
    const before = await show('savingsDeposit');
    await run(() => before.now.submit(DEPOSIT));
    const record = entries.get(KEY);
    await restart();

    const after = await show('savingsDeposit');
    expect(after.seen[0].status).toBe('idle');
    expect(after.now).toMatchObject({ status: 'noResponse', error: null });
    expect(JSON.stringify(after.now.operation)).toBe(record);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await run(() => after.now.retry());
    expect(sent(1)).toEqual(sent(0));
    expect(after.now.status).toBe('done');
  });

  test('AC6. приложение закрыли во время запроса', async () => {
    replyOnce(() => new Promise(() => {}));
    const before = await show('savingsDeposit');
    await act(async () => void before.now.submit(DEPOSIT));
    await flush();
    await restart();

    const after = await show('savingsDeposit');
    expect(after.now.status).toBe('noResponse');
    await run(() => after.now.retry());
    expect(sent(1)).toEqual(sent(0));
  });

  test('AC7. 401 на отправке и на повторе запись не удаляет', async () => {
    replyOnce(answer(refusal(401, 'unauthorized')));
    replyOnce(answer(refusal(401, 'unauthorized')));
    const view = await show('savingsDeposit');
    await run(() => view.now.submit(DEPOSIT));
    const record = entries.get(KEY);
    expect(view.now).toMatchObject({ status: 'noResponse', error: { status: 401 } });
    await run(() => view.now.retry());
    expect(view.now).toMatchObject({ status: 'noResponse', error: { status: 401 } });
    expect(entries.get(KEY)).toBe(record);
    await view.unmount();

    const again = await show('savingsDeposit');
    expect(again.now.status).toBe('noResponse');
    await run(() => again.now.retry());
    expect(again.now.status).toBe('done');
    expect(sent(2)).toEqual(sent(0));
  });
});

describe('AC8. профили', () => {
  test('чужая запись не видна, не отправляется и не меняется', async () => {
    put(deposit);
    const record = entries.get(KEY);
    const second = await show('savingsDeposit', 2);
    expect(second.now).toMatchObject({ status: 'idle', operation: null });
    expect((await run(() => second.now.retry())).status).toBe('idle');
    expect(await run(() => second.now.discard())).toBe(false);
    expect(entries.get(KEY)).toBe(record);
    expect(fetchMock).not.toHaveBeenCalled();

    await second.setProfile(1);
    expect(second.now).toMatchObject({ status: 'noResponse', operation: deposit });
    await run(() => second.now.retry());
    expect(sent(0)).toMatchObject({ key: deposit.key, body: JSON.stringify(deposit.body) });
  });

  test('после смены профиля прежняя операция не видна', async () => {
    put(deposit);
    const view = await show('savingsDeposit', 1);
    const { length } = view.seen;
    await view.setProfile(2);
    expect(view.seen.slice(length).map(({ operation }) => operation)).not.toContainEqual(deposit);
    expect(view.now.status).toBe('idle');
  });

  test('новая операция второго профиля чужую запись не заменяет', async () => {
    put(deposit);
    const record = entries.get(KEY);
    const view = await show('savingsDeposit', 2);
    replyOnce(offline);
    await run(() => view.now.submit(DEPOSIT));
    expect(JSON.parse(entries.get(KEY2) ?? '')).toMatchObject({ key: uuid(1), profileId: 2 });
    expect(entries.get(KEY)).toBe(record);
    expect(sent(0).key).toBe(uuid(1));
    expect(await run(() => view.now.discard())).toBe(true);
    expect([...entries]).toEqual([[KEY, record]]);
  });

  test('незавершённые операции у обоих: каждая повторена один раз со своим ключом', async () => {
    const second = { ...deposit, key: uuid(9), profileId: 2 };
    put(deposit);
    put(second);
    const view = await show('savingsDeposit', 1);
    for (const [profile, own] of [
      [1, deposit],
      [2, second],
    ] as const) {
      await view.setProfile(profile);
      expect(view.now).toMatchObject({ status: 'noResponse', operation: own });
      await run(() => view.now.retry());
      expect(view.now.status).toBe('done');
    }
    expect(fetchMock.mock.calls.map((_call, index) => sent(index).key)).toEqual([
      deposit.key,
      second.key,
    ]);
    expect(entries.size).toBe(0);
  });

  test('ответа первого профиля второй не ждёт', async () => {
    const reply = deferred<Response>();
    replyOnce(() => reply.promise);
    const view = await show('savingsDeposit', 1);
    const first = begin(() => view.now.submit(DEPOSIT));
    await flush();
    await view.setProfile(2);
    await run(() => view.now.submit(DEPOSIT));
    expect(view.now.status).toBe('done');
    expect([...entries.keys()]).toEqual([KEY]);

    reply.resolve(response(201));
    expect((await run(() => first)).status).toBe('done');
    expect(entries.size).toBe(0);
  });

  test('запись из прежнего общего места повторяется с тем же ключом и больше не появляется', async () => {
    entries.set(COMMON, JSON.stringify(deposit));
    const view = await show('savingsDeposit', 1);
    expect(view.now).toMatchObject({ status: 'noResponse', operation: deposit });
    expect([...entries.keys()]).toEqual([KEY]);
    await run(() => view.now.retry());
    expect(sent(0)).toMatchObject({ key: deposit.key, body: JSON.stringify(deposit.body) });
    await view.unmount();
    expect((await show('savingsDeposit', 1)).now.status).toBe('idle');
    expect(entries.size).toBe(0);
  });

  test('старая запись осталась в общем месте: после повтора удалены обе', async () => {
    entries.set(COMMON, JSON.stringify(deposit));
    secureStore.deleteItemAsync.mockRejectedValueOnce(new Error(SECRET));
    const view = await show('savingsDeposit', 1);
    expect([...entries.keys()]).toEqual([COMMON, KEY]);
    await run(() => view.now.retry());
    expect(view.now.status).toBe('done');
    expect(entries.size).toBe(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test('перенести не удалось: новую операцию отправить нельзя, запись цела', async () => {
    entries.set(COMMON, JSON.stringify(deposit));
    secureStore.setItemAsync.mockRejectedValue(new Error(SECRET));
    const view = await show('savingsDeposit', 1);
    expectNotSent(await run(() => view.now.submit(DEPOSIT)), 'storage');
    expect(fetchMock).not.toHaveBeenCalled();
    expect([...entries]).toEqual([[COMMON, JSON.stringify(deposit)]]);
  });

  test('выход забывает только свою операцию: новый вход начинает с чистой формы', async () => {
    const second = { ...deposit, key: uuid(9), profileId: 2 };
    put(deposit);
    put(second);
    const view = await show('savingsDeposit', 1);
    await view.unmount();
    secureStore.deleteItemAsync.mockRejectedValueOnce(new Error(SECRET));
    expect(await forgetPendingOperation(1)).toBe(false);
    expect(await findPendingOperation(1)).toEqual({ status: 'ok', operation: deposit });
    expect(await forgetPendingOperation(1)).toBe(true);
    expect([...entries]).toEqual([[KEY2, JSON.stringify(second)]]);
    const again = await show('savingsDeposit', 1);
    expect(again.seen.map(({ status }) => status)).not.toContain('noResponse');
    expect(again.now).toMatchObject({ status: 'idle', error: null });
  });

  test('профиля нет: ничего не читается и не отправляется', async () => {
    put(deposit);
    const view = await show('savingsDeposit', null);
    expectNotSent(await run(() => view.now.submit(DEPOSIT)), 'noProfile');
    expectNotSent(view.now, 'noProfile');
    expect((await run(() => view.now.retry())).status).toBe('failed');
    expect(await run(() => view.now.discard())).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(secureStore.getItemAsync).not.toHaveBeenCalled();
    expect(stored()).toEqual(deposit);
  });

  test.each<[string, (view: Awaited<ReturnType<typeof show>>) => Promise<unknown>]>([
    ['в том же экране', (view) => view.setProfile(2)],
    ['профиль вышел', (view) => view.setProfile(null)],
    [
      'в новом экране',
      async (view) => {
        await view.unmount();
        await show('openingBalance', 2);
      },
    ],
  ])('профиль сменился, пока операция сохранялась: %s', async (_name, change) => {
    const writing = deferred<void>();
    secureStore.setItemAsync.mockImplementationOnce(async (key, value) => {
      await writing.promise;
      entries.set(key, value);
    });
    const view = await show('savingsDeposit', 1);
    const result = begin(() => view.now.submit(DEPOSIT));
    await flush();
    await change(view as unknown as Awaited<ReturnType<typeof show>>);
    writing.resolve();
    expect(await run(() => result)).toMatchObject({
      status: 'noResponse',
      error: { reason: 'noProfile' },
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(stored()).toMatchObject({ key: uuid(1), profileId: 1 });
  });

  test('функции прежнего профиля после смены ничего не отправляют и не сохраняют', async () => {
    const view = await show('savingsDeposit', 1);
    const old = view.now;
    await view.setProfile(2);
    expectNotSent(await run(() => old.submit(DEPOSIT)), 'noProfile');
    expect(entries.size).toBe(0);
    put(deposit);
    expect((await run(() => old.retry())).status).not.toBe('done');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(stored()).toEqual(deposit);
  });
});

describe('AC9. возраст записи', () => {
  test.each([
    ['ровно 47 часов', NOW - MAX_AGE, 'noResponse', 1],
    ['47 часов и 1 мс', NOW - MAX_AGE - 1, 'expired', 0],
    ['на 5 минут впереди', NOW + SKEW, 'noResponse', 1],
    ['на 5 минут и 1 мс впереди', NOW + SKEW + 1, 'expired', 0],
  ])('%s', async (_name, createdAt, status, calls) => {
    put({ ...deposit, createdAt });
    const record = entries.get(KEY);
    const view = await show('savingsDeposit');
    expect(view.now).toMatchObject({ status, operation: { key: deposit.key } });
    const result = await run(() => view.now.retry());
    expect(fetchMock).toHaveBeenCalledTimes(calls);
    expect(result.status).toBe(calls ? 'done' : 'expired');
    expect(entries.get(KEY)).toBe(calls ? undefined : record);
  });

  test('запись устарела при открытом экране', async () => {
    replyOnce(offline);
    const view = await show('savingsDeposit');
    await run(() => view.now.submit(DEPOSIT));
    const record = entries.get(KEY);
    jest.setSystemTime(NOW + MAX_AGE + 1);

    for (let i = 0; i < 2; i++) {
      expect((await run(() => view.now.retry())).status).toBe('expired');
    }
    expect(view.now).toMatchObject({ status: 'expired', operation: { key: uuid(1) } });
    expect(entries.get(KEY)).toBe(record);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test('повторы срок не продлевают', async () => {
    fetchMock.mockImplementation(offline);
    const view = await show('savingsDeposit');
    await run(() => view.now.submit(DEPOSIT));
    jest.setSystemTime(NOW + MAX_AGE);
    expect((await run(() => view.now.retry())).status).toBe('noResponse');
    jest.setSystemTime(NOW + MAX_AGE + 1);
    expect((await run(() => view.now.retry())).status).toBe('expired');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test('из expired запрос не уходит, даже если часы перевели назад', async () => {
    put({ ...deposit, createdAt: NOW - MAX_AGE - 1 });
    const view = await show('savingsDeposit');
    jest.setSystemTime(NOW - 1000);
    expect((await run(() => view.now.retry())).status).toBe('noResponse');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('AC10. одновременные вызовы', () => {
  test('два submit подряд: один запрос', async () => {
    const view = await show('savingsDeposit');
    const [first, second] = await run(() =>
      Promise.all([view.now.submit(DEPOSIT), view.now.submit(DEPOSIT)]),
    );
    expect(first.status).toBe('done');
    expect(second.status).toBe('sending');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(secureStore.setItemAsync).toHaveBeenCalledTimes(1);
  });

  test('submit сразу при открытии, до чтения хранилища', async () => {
    put(deposit);
    const record = entries.get(KEY);
    const reading = deferred<void>();
    secureStore.getItemAsync.mockImplementationOnce(async (key) => {
      await reading.promise;
      return entries.get(key) ?? null;
    });
    const view = await show('savingsDeposit');
    const result = begin(() => view.now.submit(DEPOSIT));
    await flush();
    reading.resolve();
    expectNotSent(await run(() => result), 'pending');
    expect(view.now).toMatchObject({ status: 'noResponse', operation: deposit });
    expect(entries.get(KEY)).toBe(record);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('чтение, начатое при открытии, не сбрасывает sending', async () => {
    const reading = deferred<void>();
    secureStore.getItemAsync.mockImplementationOnce(async (key) => {
      await reading.promise;
      return entries.get(key) ?? null;
    });
    const saving = deferred<void>();
    secureStore.setItemAsync.mockImplementationOnce(async (key, value) => {
      await saving.promise;
      entries.set(key, value);
    });
    const view = await show('savingsDeposit');
    const result = begin(() => view.now.submit(DEPOSIT));
    reading.resolve();
    await flush();
    expect(view.now.status).toBe('sending');
    expect((await run(() => view.now.submit(DEPOSIT))).status).toBe('sending');
    saving.resolve();
    expect((await run(() => result)).status).toBe('done');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test('медленное удаление повреждённой записи не стирает новую', async () => {
    entries.set(KEY, '{');
    const removing = deferred<void>();
    secureStore.deleteItemAsync.mockImplementationOnce(async (key) => {
      await removing.promise;
      entries.delete(key);
    });
    const view = await show('savingsDeposit');
    const result = begin(() => view.now.submit(DEPOSIT));
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();
    removing.resolve();
    expect((await run(() => result)).status).toBe('done');
    expect(JSON.parse(storedAtFetch[0] ?? 'null')).toMatchObject({ key: uuid(1) });
  });

  test('retry и discard сразу при открытии ждут чтения хранилища', async () => {
    for (const action of ['retry', 'discard'] as const) {
      put(deposit);
      const reading = deferred<void>();
      secureStore.getItemAsync.mockImplementationOnce(async (key) => {
        await reading.promise;
        return entries.get(key) ?? null;
      });
      const view = await show('savingsDeposit');
      const result = begin<unknown>(() => view.now[action]());
      reading.resolve();
      await run(() => result);
      expect(entries.has(KEY)).toBe(false);
      await restart();
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sent(0).key).toBe(deposit.key);
  });

  test('два retry подряд: один запрос', async () => {
    put(deposit);
    const view = await show('savingsDeposit');
    const [first, second] = await run(() => Promise.all([view.now.retry(), view.now.retry()]));
    expect(first.status).toBe('done');
    expect(second.status).toBe('sending');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test('два экземпляра хука: один запрос и общее состояние', async () => {
    const one = await show('savingsDeposit');
    const two = await show('savingsDeposit');
    await run(() => Promise.all([one.now.submit(DEPOSIT), two.now.submit(DEPOSIT)]));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(one.now.status).toBe('done');
    expect(two.now.status).toBe('done');
  });

  test('разные виды: второй получает busy, его состояние не меняется', async () => {
    const one = await show('savingsDeposit');
    const two = await show('openingBalance');
    const [, second] = await run(() =>
      Promise.all([one.now.submit(DEPOSIT), two.now.submit(OPENING)]),
    );
    expectNotSent(second, 'busy');
    expect(two.now.status).toBe('idle');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sent(0).url).toContain('/savings/deposit');
  });

  test('во время отправки discard ничего не удаляет', async () => {
    const reply = deferred<Response>();
    replyOnce(() => reply.promise);
    const view = await show('savingsDeposit');
    const result = begin(() => view.now.submit(DEPOSIT));
    await flush();
    expect(await run(() => view.now.discard())).toBe(false);
    expect(stored()).toMatchObject({ key: uuid(1) });
    expect(view.now.status).toBe('sending');
    reply.resolve(response(201));
    await run(() => result);
  });

  test('экран, открытый во время проверки другого вида, потом видит свою запись', async () => {
    put(deposit);
    const other = await show('openingBalance');
    const reading = deferred<void>();
    secureStore.getItemAsync.mockImplementationOnce(async (key) => {
      await reading.promise;
      return entries.get(key) ?? null;
    });
    const result = begin(() => other.now.submit(OPENING));
    const view = await show('savingsDeposit');
    expect(view.now.status).toBe('idle');
    reading.resolve();
    expectNotSent(await run(() => result), 'pending');
    await flush();
    expect(view.now).toMatchObject({ status: 'noResponse', operation: deposit });
  });
});

describe('AC11. незавершённая запись', () => {
  test.each([
    ['свежая', NOW - 1000, 'noResponse'],
    ['устаревшая', NOW - MAX_AGE - 1, 'expired'],
  ])('%s: submit не отправляет, discard освобождает место', async (_name, createdAt, status) => {
    put({ ...deposit, createdAt });
    const record = entries.get(KEY);
    const view = await show('savingsDeposit');
    expectNotSent(await run(() => view.now.submit(DEPOSIT)), 'pending');
    expect(view.now.status).toBe(status);
    expect(entries.get(KEY)).toBe(record);

    const other = await show('openingBalance');
    expectNotSent(await run(() => other.now.submit(OPENING)), 'pending');
    expect(other.now.status).toBe('idle');
    expect(entries.get(KEY)).toBe(record);
    expect(fetchMock).not.toHaveBeenCalled();

    expect(await run(() => view.now.discard())).toBe(true);
    expect(view.now).toMatchObject({ status: 'idle', operation: null });
    expect(entries.has(KEY)).toBe(false);
    await run(() => view.now.submit(DEPOSIT));
    expect(sent(0).key).toBe(uuid(1));
  });

  test('запись появилась после открытия экрана: submit её показывает', async () => {
    const view = await show('savingsDeposit');
    put(deposit);
    expectNotSent(await run(() => view.now.submit(DEPOSIT)), 'pending');
    expect(view.now).toMatchObject({ status: 'noResponse', operation: deposit });
    expect(stored()).toEqual(deposit);
  });

  test('noResponse не принимает новую операцию, даже если запись уже исчезла', async () => {
    put(deposit);
    const view = await show('savingsDeposit');
    entries.clear();
    expectNotSent(await run(() => view.now.submit(DEPOSIT)), 'pending');
    expect(view.now).toMatchObject({ status: 'noResponse', operation: deposit });
    expect(entries.size).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('discard: удалить не вышло', async () => {
    put(deposit);
    const view = await show('savingsDeposit');
    secureStore.deleteItemAsync.mockRejectedValueOnce(new Error(SECRET));
    expect(await run(() => view.now.discard())).toBe(false);
    expect(view.now).toMatchObject({ status: 'noResponse', operation: deposit });
    secureStore.getItemAsync.mockRejectedValueOnce(new Error(SECRET));
    expect(await run(() => view.now.discard())).toBe(false);
    expect(view.now.status).toBe('noResponse');
    expect(stored()).toEqual(deposit);
  });

  test('discard и retry без незавершённой операции ничего не делают', async () => {
    const view = await show('savingsDeposit');
    for (const status of ['idle', 'done', 'failed']) {
      if (status === 'failed') replyOnce(answer(refusal(400, 'validation_error')));
      if (status !== 'idle') await run(() => view.now.submit(DEPOSIT));
      const calls = fetchMock.mock.calls.length;
      expect(view.now.status).toBe(status);
      expect(await run(() => view.now.discard())).toBe(false);
      expect((await run(() => view.now.retry())).status).toBe(status);
      expect(view.now.status).toBe(status);
      expect(fetchMock).toHaveBeenCalledTimes(calls);
    }
  });
});

describe('AC12. операцию не удалось сохранить', () => {
  test.each<[string, string, () => void, MoneyInput<'savingsDeposit'>]>([
    [
      'запись не прошла',
      'storage',
      () => secureStore.setItemAsync.mockRejectedValue(new Error(SECRET)),
      DEPOSIT,
    ],
    [
      'чтение не удалось',
      'storage',
      () => secureStore.getItemAsync.mockRejectedValue(new Error(SECRET)),
      DEPOSIT,
    ],
    [
      'нет UUID',
      'key',
      () =>
        randomUUID.mockImplementation(() => {
          throw new TypeError('crypto.randomUUID is not a function');
        }),
      DEPOSIT,
    ],
    ['сумма 0', 'invalid', () => {}, { body: { amount_cents: 0 } }],
  ])('%s: failed/%s, запрос не уходит', async (_name, reason, breakIt, input) => {
    const view = await show('savingsDeposit');
    breakIt();
    expectNotSent(await run(() => view.now.submit(input)), reason);
    expectNotSent(view.now, reason);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(entries.size).toBe(0);
  });

  test('повтор при недоступном хранилище: noResponse/storage', async () => {
    put(deposit);
    const view = await show('savingsDeposit');
    secureStore.getItemAsync.mockRejectedValueOnce(new Error(SECRET));
    await run(() => view.now.retry());
    expect(view.now).toMatchObject({
      status: 'noResponse',
      operation: deposit,
      error: { reason: 'storage' },
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await run(() => view.now.retry())).status).toBe('done');
  });
});

describe('запись завершила другая вкладка', () => {
  const gone = { status: 'noResponse', operation: deposit, error: { reason: 'gone' } };

  async function stuck() {
    put(deposit);
    return show('savingsDeposit');
  }

  test('повтор и новая отправка ничего не посылают, данные обновлены', async () => {
    const view = await stuck();
    entries.clear();
    expect(await run(() => view.now.retry())).toMatchObject(gone);
    expect(view.now.error).toBeInstanceOf(NotSentError);
    expect(invalidate.mock.calls).toEqual([['savingsDeposit']]);

    expectNotSent(await run(() => view.now.submit(DEPOSIT)), 'pending');
    expect(await run(() => view.now.retry())).toMatchObject(gone);
    expect(view.now).toMatchObject(gone);
    expect(view.seen.map(({ status }) => status).slice(1)).not.toContain('idle');
    expect(entries.size).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('discard освобождает место, следующая операция идёт со своим ключом', async () => {
    const view = await stuck();
    entries.clear();
    await run(() => view.now.retry());
    expect(await run(() => view.now.discard())).toBe(true);
    expect(view.now).toMatchObject({ status: 'idle', operation: null });
    await run(() => view.now.submit(DEPOSIT));
    expect(sent(0).key).toBe(uuid(1));
  });

  test('на её месте другая операция: она показана, но этим нажатием не отправлена', async () => {
    const view = await stuck();
    const other = { ...deposit, key: uuid(9), body: { amount_cents: 1 } };
    put(other);
    await run(() => view.now.retry());
    expect(view.now).toMatchObject({ status: 'noResponse', operation: other, error: null });
    expect(fetchMock).not.toHaveBeenCalled();
    await run(() => view.now.retry());
    expect(sent(0).key).toBe(other.key);
  });

  test('место заняла операция другого вида: прежняя не отпирается', async () => {
    const view = await stuck();
    put({ ...deposit, kind: 'openingBalance', body: OPENING.body });
    await run(() => view.now.retry());
    expect(view.now).toMatchObject(gone);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('запись устарела и исчезла: повтор не отпирает', async () => {
    put({ ...deposit, createdAt: NOW - MAX_AGE - 1 });
    const view = await show('savingsDeposit');
    entries.clear();
    await run(() => view.now.retry());
    expect(view.now).toMatchObject({ status: 'expired', error: { reason: 'gone' } });
  });

  test('экран закрыт и открыт: прежние данные не отпираются, в третий раз форма чистая', async () => {
    await (await stuck()).unmount();
    entries.clear();
    const again = await show('savingsDeposit');
    expect(again.seen.every((state) => state.status === 'noResponse')).toBe(true);
    expect(again.now).toMatchObject(gone);
    expect(invalidate.mock.calls).toEqual([['savingsDeposit']]);
    await again.unmount();
    const clean = await show('savingsDeposit');
    expect(clean.seen.every((state) => state.status === 'idle')).toBe(true);
  });
});

describe('AC13. запись не удалилась после ответа', () => {
  const failRemoval = (times: number) => {
    for (let i = 0; i < times; i++) {
      secureStore.deleteItemAsync.mockRejectedValueOnce(new Error(SECRET));
    }
  };

  test('помогла вторая попытка', async () => {
    failRemoval(1);
    const view = await show('savingsDeposit');
    await run(() => view.now.submit(DEPOSIT));
    expect(view.now.status).toBe('done');
    expect(entries.has(KEY)).toBe(false);
  });

  test.each([
    ['done', () => {}],
    ['failed', () => replyOnce(answer(refusal(409, 'conflict')))],
  ])('%s: завершённая запись не мешает новой операции', async (status, prepare) => {
    prepare();
    failRemoval(3);
    const view = await show('savingsDeposit');
    await run(() => view.now.submit(DEPOSIT));
    expect(view.now.status).toBe(status);
    expect(secureStore.deleteItemAsync).toHaveBeenCalledTimes(2);
    expect(stored()).toMatchObject({ key: uuid(1) });

    await run(() => view.now.submit(DEPOSIT));
    expect(view.now.status).toBe('done');
    expect(sent(1).key).toBe(uuid(2));
  });

  test('новый экран завершённую запись не показывает и удаляет', async () => {
    failRemoval(2);
    const view = await show('savingsDeposit');
    await run(() => view.now.submit(DEPOSIT));
    await view.unmount();
    const again = await show('savingsDeposit');
    expect(again.now.status).toBe('idle');
    expect(entries.has(KEY)).toBe(false);
  });

  test('запись другой вкладки ответ не удаляет', async () => {
    const foreign = { ...deposit, key: uuid(9) };
    replyOnce(async () => {
      put(foreign);
      return response(201);
    });
    const view = await show('savingsDeposit');
    await run(() => view.now.submit(DEPOSIT));
    expect(view.now.status).toBe('done');
    expect(stored()).toEqual(foreign);
  });
});

describe('открытие и закрытие экрана', () => {
  test('AC14. ответ после размонтирования удаляет запись', async () => {
    const reply = deferred<Response>();
    replyOnce(() => reply.promise);
    const view = await show('savingsDeposit');
    const result = begin(() => view.now.submit(DEPOSIT));
    await flush();
    await view.unmount();
    expect(fetchMock.mock.calls[0][1].signal?.aborted).toBe(false);
    reply.resolve(response(201));
    expect(await run(() => result)).toMatchObject({ status: 'done', data: RESULT });
    expect(entries.has(KEY)).toBe(false);

    const again = await show('savingsDeposit');
    expect(again.seen.map(({ status }) => status)).toEqual(['idle']);
  });

  test('экран, открытый заново во время отправки, видит sending и done', async () => {
    const reply = deferred<Response>();
    replyOnce(() => reply.promise);
    const view = await show('savingsDeposit');
    const result = begin(() => view.now.submit(DEPOSIT));
    await flush();
    await view.unmount();
    const again = await show('savingsDeposit');
    expect(again.now.status).toBe('sending');
    reply.resolve(response(201));
    await run(() => result);
    await flush();
    expect(again.now.status).toBe('done');
  });

  test.each([
    ['done', () => {}],
    ['failed', () => replyOnce(answer(refusal(409, 'conflict')))],
  ])('%s: заново открытый экран ни разу не показывает прошлый исход', async (status, prepare) => {
    prepare();
    const view = await show('savingsDeposit');
    await run(() => view.now.submit(DEPOSIT));
    expect(view.now.status).toBe(status);
    await view.unmount();
    const again = await show('savingsDeposit');
    expect(again.seen.every((state) => state.status === 'idle')).toBe(true);
  });

  test('второй экземпляр сбрасывает done, но не стирает причину noResponse', async () => {
    const view = await show('savingsDeposit');
    await run(() => view.now.submit(DEPOSIT));
    await show('savingsDeposit');
    expect(view.now.status).toBe('idle');

    replyOnce(offline);
    await run(() => view.now.submit(DEPOSIT));
    await show('savingsDeposit');
    expect(view.now).toMatchObject({ status: 'noResponse', error: { reason: 'network' } });
  });

  test('done сбрасывается при открытии, даже если идёт отправка другого вида', async () => {
    const view = await show('savingsDeposit');
    await run(() => view.now.submit(DEPOSIT));
    const other = await show('openingBalance');
    const reply = deferred<Response>();
    replyOnce(() => reply.promise);
    const result = begin(() => other.now.submit(OPENING));
    await flush();
    expect(view.now.status).toBe('done');
    await show('savingsDeposit');
    expect(view.now.status).toBe('idle');
    reply.resolve(response(201));
    await run(() => result);
    expect(other.now.status).toBe('done');
  });

  test.each<[string, () => void, string | null]>([
    ['пусто', () => entries.clear(), 'gone'],
    ['повреждена', () => entries.set(KEY, '{'), 'gone'],
    [
      'только чужая',
      () => {
        entries.clear();
        put({ ...deposit, profileId: 2 });
      },
      'gone',
    ],
    ['другого вида', () => put({ ...deposit, kind: 'openingBalance' }), 'gone'],
    ['недоступна', () => secureStore.getItemAsync.mockRejectedValue(new Error(SECRET)), null],
  ])('открыт второй экземпляр, запись %s: первый не отпирается', async (name, prepare, reason) => {
    put(deposit);
    const first = await show('savingsDeposit');
    expect(first.now.status).toBe('noResponse');
    prepare();
    const record = entries.get(KEY);
    const view = await show('savingsDeposit');
    expect(first.now).toMatchObject({
      status: 'noResponse',
      operation: deposit,
      error: reason && { reason },
    });
    expect(view.now.status).toBe('noResponse');
    expect(entries.get(KEY)).toBe(name === 'повреждена' ? undefined : record);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('восстановление во время отправки', () => {
  test('форма другого вида не стирает новую запись, опоздав с удалением повреждённой', async () => {
    const view = await show('savingsDeposit');
    entries.set(KEY, '{');
    const removals = [deferred<void>(), deferred<void>()];
    let count = 0;
    secureStore.deleteItemAsync.mockImplementation(async (key) => {
      await removals[count++]?.promise;
      entries.delete(key);
    });
    const reply = deferred<Response>();
    replyOnce(() => reply.promise);

    const result = begin(() => view.now.submit(DEPOSIT));
    await flush();
    await show('openingBalance');
    removals[0].resolve();
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    removals[1].resolve();
    await flush();
    expect(stored()).toMatchObject({ key: uuid(1) });

    reply.resolve(response(201));
    expect((await run(() => result)).status).toBe('done');
  });

  test('медленное чтение второго экземпляра не подменяет done на noResponse', async () => {
    replyOnce(offline);
    const view = await show('savingsDeposit');
    await run(() => view.now.submit(DEPOSIT));
    const old = entries.get(KEY) ?? null;
    const reading = deferred<void>();
    secureStore.getItemAsync.mockImplementationOnce(async () => {
      await reading.promise;
      return old;
    });
    await show('savingsDeposit');

    const result = begin(() => view.now.retry());
    await flush();
    reading.resolve();
    await run(() => result);
    await flush();
    expect(view.now.status).toBe('done');
  });
});

describe('AC15. обновление данных', () => {
  test.each<[string, Reply, number]>([
    ['201', answer(response(201)), 1],
    ['404', answer(refusal(404, 'not_found')), 1],
    ['409', answer(refusal(409, 'conflict')), 1],
    ['500', answer(refusal(500, 'internal_error')), 1],
    ['сеть', offline, 1],
    ['429', answer(refusal(429, 'too_many_requests')), 1],
    ['400', answer(refusal(400, 'validation_error')), 0],
    ['401', answer(refusal(401, 'unauthorized')), 0],
  ])('%s', async (_name, reply, calls) => {
    replyOnce(reply);
    const view = await show('savingsDeposit');
    await run(() => view.now.submit(DEPOSIT));
    expect(invalidate.mock.calls).toEqual(Array(calls).fill(['savingsDeposit']));
  });

  test('статус не ждёт обновления и выставляется раньше него', async () => {
    const statuses: string[] = [];
    const view = await show('savingsDeposit');
    invalidate.mockImplementation(() => {
      statuses.push(entries.has(KEY) ? 'запись лежит' : 'записи нет');
      return new Promise(() => {});
    });
    await run(() => view.now.submit(DEPOSIT));
    expect(view.now.status).toBe('done');
    expect(statuses).toEqual(['записи нет']);
    await run(() => view.now.submit(DEPOSIT));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test.each([
    ['отклонено', () => invalidate.mockRejectedValue(new Error('x'))],
    [
      'бросило',
      () =>
        invalidate.mockImplementation(() => {
          throw new Error('x');
        }),
    ],
  ])('обновление %s: операция всё равно done', async (_name, prepare) => {
    prepare();
    const view = await show('savingsDeposit');
    expect((await run(() => view.now.submit(DEPOSIT))).status).toBe('done');
  });
});

describe('AC16. утечки', () => {
  test('тело и ключ не попадают в ошибки', async () => {
    const view = await show('savingsDeposit');
    const errors: (Error | null)[] = [];
    for (const [, reply] of NO_ANSWER) {
      replyOnce(reply);
      errors.push((await run(() => view.now.submit(DEPOSIT))).error);
      const { key } = stored();
      errors.push((await run(() => view.now.submit(DEPOSIT))).error);
      for (const error of errors) {
        expect(error).toBeInstanceOf(Error);
        const text = `${String(error)} ${JSON.stringify(error)}`;
        expect(text).not.toContain(SECRET);
        expect(text).not.toContain(key);
      }
      await run(() => view.now.discard());
    }
  });

  test.each(['src/lib/pendingOperation.ts', 'src/api/money.ts', 'src/api/useMoneyMutation.ts'])(
    'в %s нет console и запасного генератора ключей',
    (path) => {
      expect(readFileSync(path, 'utf8')).not.toMatch(/console\.|Math\.random/);
    },
  );
});

describe('браузер вернул прежнюю страницу', () => {
  const comeBack = async () => {
    await act(async () => {
      for (const listener of [...mockReturned]) listener();
    });
    await flush();
  };

  test('операцию записала другая страница: форма её показывает и повторяет тем же ключом', async () => {
    const view = await show('savingsDeposit');
    put(deposit);
    await comeBack();
    expect(view.now).toMatchObject({ status: 'noResponse', operation: deposit });
    expect(fetchMock).not.toHaveBeenCalled();
    await run(() => view.now.retry());
    expect(sent(0).key).toBe(deposit.key);
  });

  test('операцию завершила другая страница: повтора нет', async () => {
    put(deposit);
    const view = await show('savingsDeposit');
    entries.delete(KEY);
    await comeBack();
    expect(view.now.error).toMatchObject({ reason: 'gone' });
    await run(() => view.now.retry());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('итог законченной операции не стирается', async () => {
    const view = await show('savingsDeposit');
    await run(() => view.now.submit(DEPOSIT));
    await comeBack();
    expect(view.now.status).toBe('done');
  });

  test('закрытая форма больше не слушает', async () => {
    const view = await show('savingsDeposit');
    expect(mockReturned.size).toBe(1);
    await view.unmount();
    expect(mockReturned.size).toBe(0);
  });
});
