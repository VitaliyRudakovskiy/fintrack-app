import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot } from 'test-renderer';

import type { Profile } from '@/api/auth';
import { request } from '@/api/client';
import { queryKeys } from '@/api/keys';
import { SessionProvider, useSession } from '@/api/session';
import { removeItem } from '@/lib/storage';
import { pendingOperationKey, STORAGE_KEYS } from '@/lib/storageKeys';
import { deferred, wait } from '@/test-utils/screen';

const mockStored = new Map<string, string>();
jest.mock('@/lib/storage', () => ({
  getItem: async (key: string) => ({ ok: true, value: mockStored.get(key) ?? null }),
  setItem: async (key: string, value: string) => {
    mockStored.set(key, value);
    return true;
  },
  removeItem: jest.fn(),
}));
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));

const ANNA = { id: 1, name: 'Анна' } as Profile;
const MAKSIM = { id: 2, name: 'Максим' } as Profile;
const pending = (profileId: number) =>
  JSON.stringify({
    kind: 'savingsDeposit',
    key: `aaaaaaaa-0000-4000-8000-00000000000${profileId}`,
    profileId,
    createdAt: Date.now(),
    body: { amount_cents: 100 },
  });
const OWN = pendingOperationKey(1);
const OTHER = pendingOperationKey(2);

const remove = jest.mocked(removeItem);
const fetchMock = jest.fn();
const originalFetch = globalThis.fetch;
const originalUrl = process.env.EXPO_PUBLIC_API_URL;
const onRender = jest.fn<void, [ReturnType<typeof useSession>]>();
let client: QueryClient;
let root: ReturnType<typeof createRoot>;

function Probe() {
  onRender(useSession());
  return null;
}
const session = () => onRender.mock.lastCall![0];
const error = (status: number, code: string) => async () =>
  new Response(JSON.stringify({ error: { code, message: '' } }), { status });
const unauthorized = error(401, 'unauthorized');
const sent = () => fetchMock.mock.calls.map(([url, init]) => `${init.method} ${url}`);

beforeEach(async () => {
  jest.useFakeTimers();
  mockStored.clear();
  mockStored.set(STORAGE_KEYS.token, 'token-1');
  mockStored.set(STORAGE_KEYS.theme, 'dark');
  mockStored.set(OWN, pending(1));
  mockStored.set(OTHER, pending(2));
  remove.mockReset().mockImplementation(async (key) => {
    mockStored.delete(key);
    return true;
  });
  fetchMock.mockReset().mockImplementation(async () => new Response(null, { status: 204 }));
  globalThis.fetch = fetchMock;
  process.env.EXPO_PUBLIC_API_URL = 'http://api.test';
  client = new QueryClient();
  client.setQueryData(queryKeys.me, ANNA);
  client.setQueryData(queryKeys.goals.list, ['цель']);
  root = createRoot();
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <SessionProvider>
          <Probe />
        </SessionProvider>
      </QueryClientProvider>,
    ),
  );
  await wait(0);
});

afterEach(async () => {
  await act(async () => session().signOut());
  await act(async () => root.unmount());
  client.clear();
  jest.useRealTimers();
  globalThis.fetch = originalFetch;
  process.env.EXPO_PUBLIC_API_URL = originalUrl;
});

const leave = () => act(async () => void session().logoutAndSignOut());

/** На входе без «Войдите снова»; остались только тема и чужая операция. */
function expectLeft() {
  expect(session()).toMatchObject({ status: 'signedOut', expired: false });
  expect([...mockStored.keys()].sort()).toEqual([OTHER, STORAGE_KEYS.theme].sort());
  expect(client.getQueryCache().getAll()).toHaveLength(0);
}

test('выход: сервер отозвал токен, своих данных на устройстве нет', async () => {
  await leave();
  await wait(0);
  expect(sent()).toEqual(['POST http://api.test/api/v1/auth/logout']);
  expect(fetchMock.mock.lastCall?.[1].headers.Authorization).toBe('Bearer token-1');
  expectLeft();
});

test.each([
  ['нет сети', async () => Promise.reject(new TypeError('Failed to fetch'))],
  ['ошибка сервера', error(500, 'internal_error')],
  ['токен уже отозван', unauthorized],
])('%s: выход всё равно выполнен', async (_name, answer) => {
  fetchMock.mockImplementation(answer);
  await leave();
  await wait(0);
  expectLeft();
});

test('сервер молчит: ждём не дольше 10 секунд', async () => {
  fetchMock.mockReturnValue(new Promise(() => {}));
  await leave();
  await wait(9_900);
  expect(session().status).toBe('signedIn');
  await wait(200);
  expectLeft();
});

test('два вызова сразу: один запрос', async () => {
  await act(async () => {
    void session().logoutAndSignOut();
    void session().logoutAndSignOut();
  });
  await wait(0);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expectLeft();
});

test('401 других запросов во время выхода: «Войдите снова» нет, операция удалена', async () => {
  const logout = deferred<Response>();
  fetchMock.mockReturnValueOnce(logout.promise).mockImplementation(unauthorized);
  await leave();
  await act(
    async () =>
      void (await Promise.allSettled([request('GET', '/goals'), request('GET', '/savings')])),
  );
  await wait(0);
  expect(session()).toMatchObject({ status: 'signedOut', expired: false });
  logout.resolve(await unauthorized());
  await wait(0);
  expect(onRender.mock.calls.some(([{ expired }]) => expired)).toBe(false);
  expectLeft();
});

test('пока ждали ответа, вошёл другой: его сеанс и операции целы', async () => {
  const logout = deferred<Response>();
  fetchMock.mockReturnValueOnce(logout.promise).mockImplementation(unauthorized);
  await leave();
  await act(async () => void (await request('GET', '/goals').catch(() => {})));
  await act(async () => session().signIn('token-2', MAKSIM));
  logout.resolve(new Response(null, { status: 204 }));
  await wait(0);
  expect(session()).toMatchObject({ status: 'signedIn', expired: false });
  expect(mockStored.get(STORAGE_KEYS.token)).toBe('token-2');
  expect(mockStored.has(OTHER)).toBe(true);
  expect(mockStored.has(OWN)).toBe(false);
  expect(client.getQueryData(queryKeys.me)).toEqual(MAKSIM);
});

test('пока ждали ответа, тот же человек вошёл снова: его новая операция цела', async () => {
  const logout = deferred<Response>();
  fetchMock.mockReturnValueOnce(logout.promise).mockImplementation(unauthorized);
  await leave();
  await act(async () => void (await request('GET', '/goals').catch(() => {})));
  await wait(0);
  expect(mockStored.has(OWN)).toBe(false);
  await act(async () => session().signIn('token-2', ANNA));
  const fresh = pending(1).replace('aaaaaaaa', 'bbbbbbbb');
  mockStored.set(OWN, fresh);
  logout.resolve(new Response(null, { status: 204 }));
  await wait(10_000);
  expect(session().status).toBe('signedIn');
  expect(mockStored.get(OWN)).toBe(fresh);
});

test.each(['сервер молчит', 'хранилище занято'])(
  'прежний выход не закончился (%s): следующий человек выходит сам',
  async (why) => {
    const removed = deferred<boolean>();
    fetchMock.mockReturnValueOnce(new Promise(() => {})).mockImplementation(unauthorized);
    await leave();
    if (why === 'хранилище занято') {
      remove.mockImplementation(async (key) => {
        if (key === OWN) return removed.promise;
        return mockStored.delete(key);
      });
    }
    await act(async () => void (await request('GET', '/goals').catch(() => {})));
    await act(async () => session().signIn('token-2', MAKSIM));
    await leave();
    await wait(0);
    expect(fetchMock.mock.calls.map(([, init]) => init.headers.Authorization)).toEqual([
      'Bearer token-1',
      'Bearer token-1',
      'Bearer token-2',
    ]);
    expect(session()).toMatchObject({ status: 'signedOut', expired: false });
    expect(mockStored.has(OTHER)).toBe(false);
    removed.resolve(true);
    await wait(0);
  },
);

/** Выход Анны застрял на хранилище, 401 закончил сеанс, вошёл следующий. Возвращает конец удаления. */
async function stuckThenSignIn(next: Profile) {
  const removed = deferred<boolean>();
  fetchMock.mockReturnValueOnce(new Promise(() => {})).mockImplementationOnce(unauthorized);
  await leave();
  remove.mockImplementationOnce(async () => {
    mockStored.delete(STORAGE_KEYS.token);
    return true;
  });
  remove.mockImplementationOnce(() => removed.promise);
  await act(async () => void (await request('GET', '/goals').catch(() => {})));
  await act(async () => session().signIn('token-2', next));
  return removed;
}

test('удаление не удалось уже после нового входа: вторая попытка не трогает новую операцию', async () => {
  const removed = await stuckThenSignIn(ANNA);
  const fresh = pending(1).replace('aaaaaaaa', 'bbbbbbbb');
  mockStored.set(OWN, fresh);
  await act(async () => removed.resolve(false));
  await wait(0);
  expect(mockStored.get(OWN)).toBe(fresh);
  expect(session().status).toBe('signedIn');
});

test('401 нового сеанса при незаконченном прежнем выходе: «Войдите снова» есть', async () => {
  const removed = await stuckThenSignIn(MAKSIM);
  fetchMock.mockImplementation(unauthorized);
  await act(async () => void (await request('GET', '/goals').catch(() => {})));
  expect(session()).toMatchObject({ status: 'signedOut', expired: true });
  await act(async () => removed.resolve(true));
});

test('прежний выход закончился во время следующего: тот остаётся выходом', async () => {
  const removed = await stuckThenSignIn(MAKSIM);
  fetchMock.mockReturnValueOnce(new Promise(() => {})).mockImplementation(unauthorized);
  await leave();
  await act(async () => removed.resolve(true));
  await wait(0);
  await act(async () => void (await request('GET', '/goals').catch(() => {})));
  await wait(0);
  expect(session()).toMatchObject({ status: 'signedOut', expired: false });
});

test('операция не удалилась: одна повторная попытка', async () => {
  let refusals = 1;
  remove.mockImplementation(async (key) => {
    if (key === OWN && refusals-- > 0) return false;
    mockStored.delete(key);
    return true;
  });
  await leave();
  await wait(0);
  expectLeft();
});

test('профиль не загружен: выход выполнен, операция ждёт своего хозяина', async () => {
  client.removeQueries({ queryKey: queryKeys.me });
  await leave();
  await wait(0);
  expect(session().status).toBe('signedOut');
  expect(mockStored.has(STORAGE_KEYS.token)).toBe(false);
  expect(mockStored.has(OWN)).toBe(true);
});
