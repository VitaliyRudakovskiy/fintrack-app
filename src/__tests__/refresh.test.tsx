import {
  focusManager,
  QueryClientProvider,
  useQuery,
  type UseQueryResult,
} from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { ExpoRoot } from 'expo-router/build/ExpoRoot';
import { inMemoryContext } from 'expo-router/build/testing-library/context-stubs';
import { act, useEffect, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { createRoot } from 'test-renderer';

import { NoResponseError } from '@/api/client';
import { queryKeys } from '@/api/keys';
import { queryClient } from '@/api/queryClient';
import { useRefreshByUser, useRefreshOnFocus } from '@/api/refresh';
import { setupAppFocus } from '@/lib/appFocus';

const fetchMe = jest.fn();
const fetchGoals = jest.fn();
const fetchProfiles = jest.fn();

type HomeProbe = {
  me: UseQueryResult<string>;
  user: ReturnType<typeof useRefreshByUser>;
  rerender: () => void;
};

const onHomeRender = jest.fn<void, [HomeProbe]>();
let root: ReturnType<typeof createRoot>;

function Layout() {
  // Чужие данные, активные всё время: возврат на экран их не трогает.
  useQuery({ queryKey: queryKeys.profiles, queryFn: fetchProfiles });
  return <Stack />;
}

function Home() {
  const [, setCount] = useState(0);
  const me = useQuery<string>({ queryKey: queryKeys.me, queryFn: fetchMe });
  useRefreshOnFocus([queryKeys.me]);
  const user = useRefreshByUser([queryKeys.me, queryKeys.profiles]);
  useEffect(() => {
    onHomeRender({ me: { ...me }, user, rerender: () => setCount((count) => count + 1) });
  });
  return null;
}

function Goals() {
  useQuery({ queryKey: queryKeys.goals.list, queryFn: fetchGoals });
  useRefreshOnFocus([queryKeys.goals.list]);
  return null;
}

function home(): HomeProbe {
  const probe = onHomeRender.mock.lastCall?.[0];
  if (!probe) throw new Error('Главный экран не открыт');
  return probe;
}

const context = inMemoryContext({ _layout: Layout, index: Home, goals: Goals });

const wait = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));

async function navigate(action: () => void) {
  await act(async () => action());
  await wait(0);
}

async function openApp() {
  root = createRoot();
  await act(async () => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <ExpoRoot context={context} location="/" />
      </QueryClientProvider>,
    );
  });
  await wait(0);
}

function deferred() {
  let resolve!: (value: string) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<string>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  jest.useFakeTimers();
  onHomeRender.mockClear();
  fetchMe.mockReset().mockResolvedValue('me');
  fetchGoals.mockReset().mockResolvedValue('goals');
  fetchProfiles.mockReset().mockResolvedValue('profiles');
});

afterEach(async () => {
  await act(async () => root.unmount());
  queryClient.clear();
  focusManager.setFocused(undefined);
  jest.useRealTimers();
});

describe('возврат в приложение', () => {
  const remove = jest.fn();
  let changeState: (state: AppStateStatus) => void;

  beforeEach(() => {
    const listen = jest.mocked(AppState.addEventListener);
    listen.mockClear();
    listen.mockReturnValue({ remove });
    setupAppFocus();
    expect(listen).toHaveBeenCalledTimes(1);
    expect(listen.mock.calls[0][0]).toBe('change');
    changeState = listen.mock.calls[0][1];
  });

  const returnToApp = async () => {
    await act(async () => changeState('active'));
    await wait(0);
  };

  test.each([
    [30_000, 1],
    [30_001, 2],
  ])('данным %d мс: всего запросов %d', async (age, calls) => {
    await openApp();
    expect(fetchMe).toHaveBeenCalledTimes(1);

    await act(async () => changeState('background'));
    await wait(age);
    expect(fetchMe).toHaveBeenCalledTimes(1);
    await returnToApp();
    expect(fetchMe).toHaveBeenCalledTimes(calls);
  });

  test('подписка на AppState снимается вместе с последним клиентом', async () => {
    await openApp();
    remove.mockClear();
    await act(async () => root.unmount());
    expect(remove).toHaveBeenCalledTimes(1);
  });
});

describe('возврат на экран', () => {
  test.each([
    [30_000, 1],
    [30_001, 2],
  ])('данным %d мс: всего запросов %d, чужие не обновляются', async (age, calls) => {
    await openApp();
    await navigate(() => router.push('/goals'));
    expect(fetchGoals).toHaveBeenCalledTimes(1);
    await wait(age);
    expect(fetchMe).toHaveBeenCalledTimes(1);

    await navigate(() => router.back());
    expect(fetchMe).toHaveBeenCalledTimes(calls);
    expect(fetchGoals).toHaveBeenCalledTimes(1);
    expect(fetchProfiles).toHaveBeenCalledTimes(1);
  });

  test('первое открытие при устаревшем кэше даёт один запрос', async () => {
    await openApp();
    queryClient.setQueryData(queryKeys.goals.list, 'old', { updatedAt: Date.now() - 60_000 });
    await navigate(() => router.push('/goals'));
    expect(fetchGoals).toHaveBeenCalledTimes(1);
  });

  test('перерисовка устаревшего экрана запросов не вызывает', async () => {
    await openApp();
    await wait(60_000);
    const renders = onHomeRender.mock.calls.length;
    await act(async () => home().rerender());
    await wait(0);
    expect(onHomeRender.mock.calls.length).toBeGreaterThan(renders);
    expect(fetchMe).toHaveBeenCalledTimes(1);
  });

  test('открытый экран за пять минут новых запросов не делает', async () => {
    await openApp();
    await wait(5 * 60_000);
    expect(fetchMe).toHaveBeenCalledTimes(1);
    expect(fetchProfiles).toHaveBeenCalledTimes(1);
  });
});

describe('обновление жестом', () => {
  test('запрашивает свежие данные, повторный жест второго запроса не создаёт', async () => {
    await openApp();
    expect(home().user.refreshing).toBe(false);
    const next = deferred();
    fetchMe.mockReturnValueOnce(next.promise);

    await act(async () => void home().user.onRefresh());
    await act(async () => void home().user.onRefresh());
    await wait(0);
    expect(fetchMe).toHaveBeenCalledTimes(2);
    expect(home().user.refreshing).toBe(true);
    expect(home().me.data).toBe('me');

    next.resolve('new');
    await wait(0);
    expect(home().user.refreshing).toBe(false);
    expect(home().me.data).toBe('new');

    await act(async () => void home().user.onRefresh());
    await wait(0);
    expect(fetchMe).toHaveBeenCalledTimes(3);
  });

  test('пока один из разделов грузится, повторный жест не запрашивает уже готовый', async () => {
    await openApp();
    const slow = deferred();
    fetchProfiles.mockReturnValueOnce(slow.promise);

    await act(async () => void home().user.onRefresh());
    await wait(0);
    expect(home().me).toMatchObject({ isFetching: false });
    expect(home().user.refreshing).toBe(true);
    await act(async () => void home().user.onRefresh());
    await wait(0);
    expect(fetchMe).toHaveBeenCalledTimes(2);
    expect(fetchProfiles).toHaveBeenCalledTimes(2);

    slow.resolve('profiles');
    await wait(0);
    expect(home().user.refreshing).toBe(false);
  });

  test('после ошибки refreshing сбрасывается, прежние данные остаются', async () => {
    await openApp();
    fetchMe.mockRejectedValue(new NoResponseError('network', null));

    await act(async () => void home().user.onRefresh());
    await wait(999);
    expect(home().user.refreshing).toBe(true);
    await wait(1);
    expect(home().user.refreshing).toBe(false);
    expect(fetchMe).toHaveBeenCalledTimes(3);
    expect(home().me).toMatchObject({ data: 'me', status: 'error' });
  });

  test('фоновое обновление не включает refreshing, жест присоединяется к нему', async () => {
    await openApp();
    const next = deferred();
    fetchMe.mockReturnValueOnce(next.promise);
    await act(async () => void queryClient.refetchQueries({ queryKey: queryKeys.me }));
    await wait(0);
    expect(home().me).toMatchObject({ data: 'me', isFetching: true });
    expect(home().user.refreshing).toBe(false);

    await act(async () => void home().user.onRefresh());
    await wait(0);
    expect(home().user.refreshing).toBe(true);
    expect(fetchMe).toHaveBeenCalledTimes(2);

    next.reject(new Error('boom'));
    await wait(0);
    expect(home().user.refreshing).toBe(false);
    expect(home().me).toMatchObject({ data: 'me', isFetching: false });
  });
});
