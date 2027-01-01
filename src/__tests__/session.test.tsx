import { QueryClient, QueryClientProvider, useMutation, useQuery } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot } from 'test-renderer';

import type { Profile } from '@/api/auth';
import { request } from '@/api/client';
import { currentSession } from '@/api/currentSession';
import { queryKeys } from '@/api/keys';
import { STALE_TIME_MS } from '@/api/queryClient';
import { SessionProvider, useSession } from '@/api/session';
import { useMe } from '@/api/useMe';
import { getItem, removeItem, setItem } from '@/lib/storage';
import type { ReadResult } from '@/lib/storageKeys';

jest.mock('@/lib/storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

const read = jest.mocked(getItem);
const write = jest.mocked(setItem);
const remove = jest.mocked(removeItem);
const fetchMock = jest.fn();
const originalFetch = globalThis.fetch;
const originalUrl = process.env.EXPO_PUBLIC_API_URL;

const KEY = 'fintrack.token';
const ANNA = { id: 1, name: 'Анна' } as Profile;
const MAKSIM = { id: 2, name: 'Максим' } as Profile;

type Seen = {
  session: ReturnType<typeof useSession>;
  me: ReturnType<typeof useMe>;
};

const onRender = jest.fn<void, [Seen]>();
let client: QueryClient;
let root: ReturnType<typeof createRoot>;
let stored: string | null;

function Probe() {
  const session = useSession();
  const { data, status, fetchStatus } = useMe();
  onRender({ session, me: { data, status, fetchStatus } as Seen['me'] });
  return null;
}

const seen = () => onRender.mock.lastCall![0];
const status = () => seen().session.status;
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));

async function start() {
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
  await settle();
}

const signIn = (token: string, profile: Profile) =>
  act(async () => seen().session.signIn(token, profile));
const signOut = () => act(async () => seen().session.signOut());

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((onResolve) => {
    resolve = onResolve;
  });
  return { promise, resolve };
}

const answer = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const sentToken = async () => {
  fetchMock.mockClear();
  await request('GET', '/goals');
  return fetchMock.mock.lastCall?.[1].headers.Authorization;
};

beforeEach(() => {
  jest.clearAllMocks();
  stored = null;
  read.mockImplementation(async () => ({ ok: true, value: stored }));
  write.mockImplementation(async (_key, value) => {
    stored = value;
    return true;
  });
  remove.mockImplementation(async () => {
    stored = null;
    return true;
  });
  fetchMock.mockImplementation(async () => answer(ANNA));
  globalThis.fetch = fetchMock;
  process.env.EXPO_PUBLIC_API_URL = 'http://api.test';
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: STALE_TIME_MS } },
  });
});

afterEach(async () => {
  await signOut();
  await act(async () => root.unmount());
  client.clear();
  globalThis.fetch = originalFetch;
  process.env.EXPO_PUBLIC_API_URL = originalUrl;
});

describe('запуск', () => {
  test.each<[string, ReadResult, string]>([
    ['токен есть', { ok: true, value: 'token-1' }, 'signedIn'],
    ['токена нет', { ok: true, value: null }, 'signedOut'],
    ['токен пустой', { ok: true, value: '' }, 'signedOut'],
    ['хранилище недоступно', { ok: false }, 'signedOut'],
  ])('%s', async (_name, result, expected) => {
    const answerLater = deferred<ReadResult>();
    read.mockReturnValue(answerLater.promise);
    await start();
    expect(read.mock.calls).toEqual([[KEY]]);
    expect(status()).toBe('loading');
    answerLater.resolve(result);
    await settle();
    expect(status()).toBe(expected);
  });

  test('без сети сохранённый токен остаётся сеансом', async () => {
    stored = 'token-1';
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await start();
    expect(seen().me.status).toBe('error');
    expect(status()).toBe('signedIn');
    expect(remove).not.toHaveBeenCalled();
  });
});

test('провайдер размонтирован до ответа хранилища: токен не меняется', async () => {
  const late = deferred<ReadResult>();
  read.mockReturnValueOnce(late.promise);
  await start();
  await act(async () => root.unmount());

  stored = 'token-2';
  await start();
  late.resolve({ ok: true, value: 'token-1' });
  await settle();
  expect(await sentToken()).toBe('Bearer token-2');
});

describe('useMe', () => {
  test('профиль берётся из GET /auth/me с сохранённым токеном', async () => {
    stored = 'token-1';
    await start();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://api.test/api/v1/auth/me',
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer token-1' },
      }),
    );
    expect(seen().me.data).toEqual(ANNA);
  });

  test('без сеанса запроса нет', async () => {
    await start();
    expect(seen().me.fetchStatus).toBe('idle');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('signIn', () => {
  test('сохраняет токен, профиль уже в кэше, чужих данных там нет', async () => {
    await start();
    client.setQueryData(queryKeys.goals.list, ['чужая цель']);
    await signIn('token-1', ANNA);
    expect(write.mock.calls).toEqual([[KEY, 'token-1']]);
    expect(status()).toBe('signedIn');
    expect(client.getQueryCache().getAll()).toHaveLength(1);
    expect(client.getQueryData(queryKeys.me)).toEqual(ANNA);
    expect(await sentToken()).toBe('Bearer token-1');
  });

  test('сеанс открывается после записи токена', async () => {
    await start();
    const saved = deferred<boolean>();
    write.mockReturnValue(saved.promise);
    let signedIn!: Promise<void>;
    await act(async () => {
      signedIn = seen().session.signIn('token-1', ANNA);
    });
    expect(status()).toBe('signedOut');
    saved.resolve(true);
    await act(async () => signedIn);
    expect(status()).toBe('signedIn');
  });

  test('токен не сохранился: сеанс всё равно открыт', async () => {
    write.mockResolvedValue(false);
    await start();
    await signIn('token-1', ANNA);
    expect(status()).toBe('signedIn');
    expect(await sentToken()).toBe('Bearer token-1');
  });
});

describe('signOut', () => {
  function Mutation({ onReady }: { onReady: (run: () => void) => void }) {
    const { mutate } = useMutation({ mutationFn: async () => 'ok' });
    onReady(mutate);
    return null;
  }

  test('убирает токен, запросы и мутации', async () => {
    stored = 'token-1';
    await start();
    let mutate!: () => void;
    const extra = createRoot();
    await act(async () =>
      extra.render(
        <QueryClientProvider client={client}>
          <Mutation onReady={(run) => (mutate = run)} />
        </QueryClientProvider>,
      ),
    );
    await act(async () => mutate());
    expect(client.getMutationCache().getAll()).toHaveLength(1);
    client.setQueryData(queryKeys.goals.list, ['цель']);

    await signOut();
    expect(status()).toBe('signedOut');
    expect(stored).toBeNull();
    expect(remove.mock.calls).toEqual([[KEY]]);
    expect(client.getQueryData(queryKeys.goals.list)).toBeUndefined();
    expect(client.getQueryData(queryKeys.me)).toBeUndefined();
    expect(client.getMutationCache().getAll()).toHaveLength(0);
    expect(await sentToken()).toBeUndefined();
    await act(async () => extra.unmount());
  });

  test('запись отклонилась: следующие всё равно выполняются', async () => {
    await start();
    write.mockRejectedValueOnce(new Error('сбой хранилища'));
    await act(async () => {
      await expect(seen().session.signIn('token-1', ANNA)).rejects.toThrow('сбой хранилища');
    });
    stored = 'token-1';
    await signOut();
    expect(stored).toBeNull();
    await signIn('token-2', MAKSIM);
    expect(stored).toBe('token-2');
  });

  test('токена и данных нет сразу, до ответа хранилища', async () => {
    stored = 'token-1';
    await start();
    const removed = deferred<boolean>();
    remove.mockReturnValueOnce(removed.promise);
    let signedOut!: Promise<void>;
    await act(async () => {
      signedOut = seen().session.signOut();
      expect(client.getQueryData(queryKeys.me)).toBeUndefined();
    });
    expect(status()).toBe('signedOut');
    expect(await sentToken()).toBeUndefined();
    removed.resolve(true);
    await act(async () => signedOut);
  });

  test('поздний ответ старого запроса в кэш не попадает', async () => {
    stored = 'token-1';
    await start();
    const late = deferred<string[]>();
    function Goals() {
      useQuery({ queryKey: queryKeys.goals.list, queryFn: () => late.promise });
      return null;
    }
    const extra = createRoot();
    await act(async () =>
      extra.render(
        <QueryClientProvider client={client}>
          <Goals />
        </QueryClientProvider>,
      ),
    );
    await act(async () => {
      extra.unmount();
      await seen().session.signOut();
    });
    late.resolve(['цель']);
    await settle();
    expect(client.getQueryData(queryKeys.goals.list)).toBeUndefined();
  });

  test('токен не удалился: одна повторная попытка, ошибки наружу нет', async () => {
    stored = 'token-1';
    await start();
    remove.mockResolvedValue(false);
    await signOut();
    expect(remove).toHaveBeenCalledTimes(2);
    expect(status()).toBe('signedOut');
  });

  test('два вызова сразу и вызов без сеанса безопасны', async () => {
    stored = 'token-1';
    await start();
    await act(async () => {
      const { session } = seen();
      await Promise.all([session.signOut(), session.signOut()]);
    });
    await signOut();
    expect(status()).toBe('signedOut');
    expect(stored).toBeNull();
  });

  test('выход во время входа: поздняя запись не возвращает токен', async () => {
    await start();
    const saved = deferred<void>();
    write.mockImplementation(async (_key, value) => {
      await saved.promise;
      stored = value;
      return true;
    });
    await act(async () => {
      const { session } = seen();
      const both = [session.signIn('token-1', ANNA), session.signOut()];
      saved.resolve();
      await Promise.all(both);
    });
    expect(stored).toBeNull();
    expect(status()).toBe('signedOut');
  });

  test('после выхода может войти другой', async () => {
    stored = 'token-1';
    await start();
    await signOut();
    fetchMock.mockClear();
    await signIn('token-2', MAKSIM);
    await settle();
    // Профиль пришёл вместе с токеном, лишнего запроса нет.
    expect(fetchMock).not.toHaveBeenCalled();
    expect(stored).toBe('token-2');
    expect(seen().me.data).toEqual(MAKSIM);
    expect(await sentToken()).toBe('Bearer token-2');
  });
});

describe('сервер отозвал сеанс', () => {
  const unauthorized = async () =>
    new Response(JSON.stringify({ error: { code: 'unauthorized', message: '' } }), { status: 401 });
  const ask = (times = 1) =>
    act(async () => {
      await Promise.allSettled(Array.from({ length: times }, () => request('GET', '/goals')));
    });

  async function open() {
    stored = 'token-1';
    await start();
    client.setQueryData(queryKeys.goals.list, ['цель']);
    fetchMock.mockClear();
  }

  test('401: данных и токена нет, сеанс помечен истёкшим, выход на сервер не отправлен', async () => {
    await open();
    expect(seen().session.expired).toBe(false);
    fetchMock.mockImplementation(unauthorized);
    await ask();
    await settle();
    expect(seen().session).toMatchObject({ status: 'signedOut', expired: true });
    expect(
      client
        .getQueryCache()
        .getAll()
        .filter(({ state }) => state.data),
    ).toHaveLength(0);
    expect(stored).toBeNull();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['http://api.test/api/v1/goals']);
  });

  test('несколько 401 сразу: сеанс завершён один раз', async () => {
    await open();
    fetchMock.mockImplementation(unauthorized);
    onRender.mockClear();
    await ask(3);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    await settle();
    expect(remove).toHaveBeenCalledTimes(1);
    const statuses = onRender.mock.calls.map(([{ session }]) => session.status);
    expect(statuses.lastIndexOf('signedIn')).toBeLessThan(statuses.indexOf('signedOut'));
  });

  test('поздний 401 от прежнего токена новый сеанс не трогает', async () => {
    await open();
    const late = deferred<Response>();
    fetchMock.mockReturnValueOnce(late.promise);
    const old = request('GET', '/goals').catch(() => {});
    await signOut();
    await signIn('token-2', MAKSIM);
    late.resolve(await unauthorized());
    await act(async () => old);
    expect(seen().session).toMatchObject({ status: 'signedIn', expired: false });
    expect(stored).toBe('token-2');
  });

  test.each([
    ['ошибка сервера', async () => new Response('{}', { status: 500 })],
    ['нет сети', async () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('%s сеанс не завершает', async (_name, reply) => {
    await open();
    fetchMock.mockImplementation(reply);
    await ask();
    expect(seen().session).toMatchObject({ status: 'signedIn', expired: false });
    expect(stored).toBe('token-1');
  });

  test.each([
    ['вход', () => signIn('token-2', ANNA)],
    ['явный выход', () => signOut()],
  ])('%s сбрасывает пометку', async (_name, action) => {
    await open();
    fetchMock.mockImplementation(unauthorized);
    await ask();
    expect(seen().session.expired).toBe(true);
    await action();
    expect(seen().session.expired).toBe(false);
  });

  test('незавершённая денежная операция остаётся в хранилище', async () => {
    await open();
    fetchMock.mockImplementation(unauthorized);
    await ask();
    await settle();
    expect(remove.mock.calls).toEqual([[KEY]]);
  });
});

test('метка сеанса новая после входа, после выхода и после отказа сервера', async () => {
  await start();
  const labels = [currentSession()];
  await signIn('token-1', ANNA);
  labels.push(currentSession());
  await signOut();
  labels.push(currentSession());
  await signIn('token-2', ANNA);
  labels.push(currentSession());
  await settle();
  expect(currentSession()).toBe(labels[3]);
  fetchMock.mockImplementation(
    async () => new Response('{"error":{"code":"unauthorized"}}', { status: 401 }),
  );
  await act(async () => request('GET', '/goals').catch(() => {}));
  labels.push(currentSession());
  expect(new Set(labels).size).toBe(labels.length);
});

test('вне провайдера useSession бросает ошибку', async () => {
  await start();
  const alone = createRoot();
  function Alone() {
    useSession();
    return null;
  }
  const render = async () => {
    await act(async () => alone.render(<Alone />));
  };
  await expect(render()).rejects.toThrow('useSession вызван вне SessionProvider');
});
