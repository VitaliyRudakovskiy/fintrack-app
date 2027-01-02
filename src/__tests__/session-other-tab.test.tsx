// Сеанс изменила другая страница приложения: соседняя вкладка или та, с которой вернулись «Назад».
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, useEffect } from 'react';
import { createRoot } from 'test-renderer';

import type { Profile } from '@/api/auth';
import { request } from '@/api/client';
import { currentSession } from '@/api/currentSession';
import { queryKeys } from '@/api/keys';
import { SessionProvider, useSession } from '@/api/session';
import { getItem, removeItem, setItem } from '@/lib/storage';
import { pendingOperationKey, STORAGE_KEYS } from '@/lib/storageKeys';
import { deferred, wait } from '@/test-utils/screen';

jest.mock('@/lib/storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));
const mockReturns = new Set<() => void>();
jest.mock('@/lib/pageReturn', () => ({
  onPageReturn: (listener: () => void) => {
    mockReturns.add(listener);
    return () => mockReturns.delete(listener);
  },
}));
const mockChanges = new Map<() => void, string>();
jest.mock('@/lib/storageChange', () => ({
  onStorageChange: (key: string, listener: () => void) => {
    mockChanges.set(listener, key);
    return () => mockChanges.delete(listener);
  },
}));
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));

const ANNA = { id: 1, name: 'Анна' } as Profile;
const MAKSIM = { id: 2, name: 'Максим' } as Profile;
const TOKEN = STORAGE_KEYS.token;
const OWN = pendingOperationKey(1);

const stored = new Map<string, string>();
const fetchMock = jest.fn();
const originalFetch = globalThis.fetch;
const originalUrl = process.env.EXPO_PUBLIC_API_URL;
const onRender = jest.fn<void, [ReturnType<typeof useSession>]>();
let client: QueryClient;
let root: ReturnType<typeof createRoot>;

let latest: ReturnType<typeof useSession>;

function Probe() {
  const session = useSession();
  useEffect(() => {
    latest = session;
  });
  onRender(session);
  return null;
}
const session = () => latest;
const statuses = () => onRender.mock.calls.map(([{ status }]) => status);
const cached = () => client.getQueryCache().getAll();
const authorization = () => fetchMock.mock.lastCall?.[1].headers.Authorization;

beforeEach(async () => {
  jest.useFakeTimers();
  stored.clear();
  stored.set(TOKEN, 'token-1');
  stored.set(OWN, 'операция');
  jest
    .mocked(getItem)
    .mockReset()
    .mockImplementation(async (key) => ({
      ok: true,
      value: stored.get(key) ?? null,
    }));
  jest
    .mocked(setItem)
    .mockReset()
    .mockImplementation(async (key, value) => {
      stored.set(key, value);
      return true;
    });
  jest
    .mocked(removeItem)
    .mockReset()
    .mockImplementation(async (key) => {
      stored.delete(key);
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
  onRender.mockClear();
});

afterEach(async () => {
  // Токен общий для файла: без выхода он достался бы следующему тесту.
  await act(async () => session().signOut());
  await act(async () => root.unmount());
  expect(mockReturns.size + mockChanges.size).toBe(0);
  client.clear();
  jest.useRealTimers();
  globalThis.fetch = originalFetch;
  process.env.EXPO_PUBLIC_API_URL = originalUrl;
});

const comeBack = () => act(async () => mockReturns.forEach((listener) => listener()));
const otherTab = () =>
  act(async () =>
    mockChanges.forEach((key, listener) => {
      expect(key).toBe(TOKEN);
      listener();
    }),
  );
const WAYS = [
  ['возврат из памяти браузера', comeBack],
  ['другая вкладка', otherTab],
] as const;

/** Сеанс и данные на месте, экран не перерисован. */
function expectUntouched() {
  expect(onRender).not.toHaveBeenCalled();
  expect(client.getQueryData(queryKeys.me)).toEqual(ANNA);
}

describe.each(WAYS)('%s', (_name, notice) => {
  test('там вышли: вход, кэш пуст, без запросов и «Войдите снова»', async () => {
    stored.delete(TOKEN);
    const before = currentSession();
    await notice();
    expect(session()).toMatchObject({ status: 'signedOut', expired: false });
    expect(onRender.mock.calls.some(([{ expired }]) => expired)).toBe(false);
    expect(cached()).toHaveLength(0);
    expect(currentSession()).not.toBe(before);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(removeItem).not.toHaveBeenCalled();
    expect(stored.get(OWN)).toBe('операция');
    await request('GET', '/goals');
    expect(authorization()).toBeUndefined();
  });

  test('там вошли заново: прежние экраны закрыты, дальше новый токен', async () => {
    stored.set(TOKEN, 'token-2');
    const before = currentSession();
    await notice();
    await wait(0);
    expect(statuses()).toEqual(['signedOut', 'signedIn']);
    expect(session().expired).toBe(false);
    expect(cached()).toHaveLength(0);
    expect(currentSession()).not.toBe(before);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(Object.fromEntries(stored)).toEqual({
      [TOKEN]: 'token-2',
      [OWN]: 'операция',
    });
    await request('GET', '/goals');
    expect(authorization()).toBe('Bearer token-2');
  });

  test('токен прежний: ничего не меняется', async () => {
    await notice();
    expectUntouched();
  });

  test('хранилище не прочиталось: ничего не меняется', async () => {
    stored.delete(TOKEN);
    jest.mocked(getItem).mockResolvedValue({ ok: false });
    await notice();
    expectUntouched();
  });

  test('на экране входа чужой токен не подхватывается', async () => {
    await act(async () => session().signOut());
    onRender.mockClear();
    stored.set(TOKEN, 'token-2');
    await notice();
    expect(onRender).not.toHaveBeenCalled();
    expect(stored.get(TOKEN)).toBe('token-2');
  });
});

/** Вошёл Максим, но токен не записался. В хранилище остаётся left. */
async function unsavedSignIn(left: string | null) {
  stored.delete(TOKEN);
  await comeBack();
  if (left) stored.set(TOKEN, left);
  jest.mocked(setItem).mockResolvedValue(false);
  await act(async () => session().signIn('token-2', MAKSIM));
  onRender.mockClear();
}

test('401 пришёл раньше, чем узнали о новом входе: новый токен цел', async () => {
  stored.set(TOKEN, 'token-2');
  fetchMock.mockImplementation(
    async () => new Response(JSON.stringify({ error: { code: 'unauthorized' } }), { status: 401 }),
  );
  await act(async () => void (await request('GET', '/goals').catch(() => {})));
  await wait(0);
  expect(session()).toMatchObject({ status: 'signedOut', expired: true });
  expect(stored.get(TOKEN)).toBe('token-2');
});

describe('токен не сохранился при входе', () => {
  test.each([null, 'token-1'])('в хранилище осталось %j: сеанс живёт', async (left) => {
    await unsavedSignIn(left);
    await comeBack();
    await otherTab();
    expect(onRender).not.toHaveBeenCalled();
    expect(client.getQueryData(queryKeys.me)).toEqual(MAKSIM);
    await request('GET', '/goals');
    expect(authorization()).toBe('Bearer token-2');
  });

  test('потом в другой вкладке вошёл другой: его сеанс', async () => {
    await unsavedSignIn(null);
    stored.set(TOKEN, 'token-3');
    await otherTab();
    await wait(0);
    expect(statuses()).toEqual(['signedOut', 'signedIn']);
    await request('GET', '/goals');
    expect(authorization()).toBe('Bearer token-3');
  });
});

test('вход ещё пишет токен: ложного выхода нет', async () => {
  stored.delete(TOKEN);
  await comeBack();
  const written = deferred<void>();
  jest.mocked(setItem).mockImplementation(async (key, value) => {
    await written.promise;
    stored.set(key, value);
    return true;
  });
  await act(async () => void session().signIn('token-2', MAKSIM));
  await comeBack();
  await act(async () => written.resolve());
  expect(session().status).toBe('signedIn');
  expect(client.getQueryData(queryKeys.me)).toEqual(MAKSIM);
});

test('пока читали хранилище, вошли здесь: старое чтение новый сеанс не трогает', async () => {
  const read = deferred<{ ok: true; value: null }>();
  jest.mocked(getItem).mockReturnValueOnce(read.promise);
  await otherTab();
  await act(async () => void session().signIn('token-2', MAKSIM));
  await act(async () => read.resolve({ ok: true, value: null }));
  expect(session().status).toBe('signedIn');
  expect(client.getQueryData(queryKeys.me)).toEqual(MAKSIM);
  expect(stored.get(TOKEN)).toBe('token-2');
});

test('здесь выходили, а в другой вкладке уже вошли: её токен и операция целы', async () => {
  fetchMock.mockReturnValueOnce(new Promise(() => {}));
  await act(async () => void session().logoutAndSignOut());
  stored.set(TOKEN, 'token-2');
  await otherTab();
  await wait(11_000);
  expect(session()).toMatchObject({ status: 'signedIn', expired: false });
  expect(Object.fromEntries(stored)).toEqual({
    [TOKEN]: 'token-2',
    [OWN]: 'операция',
  });
});
