import { MutationObserver, onlineManager, QueryObserver } from '@tanstack/react-query';

import { ApiError, NoResponseError, RequestAbortedError } from '@/api/client';
import { queryKeys } from '@/api/keys';
import { queryClient } from '@/api/queryClient';

const noResponse = () => new NoResponseError('network', null);

beforeEach(() => {
  jest.useFakeTimers();
  queryClient.mount();
});

afterEach(() => {
  onlineManager.setOnline(true);
  queryClient.unmount();
  queryClient.clear();
  jest.useRealTimers();
});

describe('ключи', () => {
  const filters = { from: '2026-12-01', to: '2026-12-31', type: 'expense', limit: 50 } as const;

  test('совпадают с таблицей', () => {
    expect(queryKeys.me).toEqual(['me']);
    expect(queryKeys.profiles).toEqual(['profiles']);
    expect(queryKeys.categories).toEqual(['categories']);
    expect(queryKeys.transactions.all).toEqual(['transactions']);
    expect(queryKeys.transactions.list(filters)).toEqual(['transactions', 'list', filters]);
    expect(queryKeys.summary.all).toEqual(['summary']);
    expect(queryKeys.summary.range('2026-12-01', '2026-12-31')).toEqual([
      'summary',
      '2026-12-01',
      '2026-12-31',
    ]);
    expect(queryKeys.savings).toEqual(['savings']);
    expect(queryKeys.savingsDeposits.all).toEqual(['savingsDeposits']);
    expect(queryKeys.savingsDeposits.list({ offset: 50 })).toEqual([
      'savingsDeposits',
      { offset: 50 },
    ]);
    expect(queryKeys.goals.all).toEqual(['goals']);
    expect(queryKeys.goals.list).toEqual(['goals', 'list']);
    expect(queryKeys.goals.detail(7)).toEqual(['goals', 'detail', 7]);
    expect(queryKeys.goalDeposits.all).toEqual(['goalDeposits']);
    expect(queryKeys.goalDeposits.byGoal(7, { limit: 20 })).toEqual([
      'goalDeposits',
      7,
      { limit: 20 },
    ]);
  });

  test('префикс накрывает только свой раздел', () => {
    const sections = {
      me: [queryKeys.me],
      profiles: [queryKeys.profiles],
      categories: [queryKeys.categories],
      transactions: [queryKeys.transactions.list({}), queryKeys.transactions.list(filters)],
      summary: [queryKeys.summary.range('2026-12-01', '2026-12-31')],
      savings: [queryKeys.savings],
      savingsDeposits: [
        queryKeys.savingsDeposits.list({}),
        queryKeys.savingsDeposits.list({ offset: 50 }),
      ],
      goals: [queryKeys.goals.list, queryKeys.goals.detail(7)],
      goalDeposits: [queryKeys.goalDeposits.byGoal(7, {}), queryKeys.goalDeposits.byGoal(8, {})],
    };
    const prefixes: Record<keyof typeof sections, readonly unknown[]> = {
      me: queryKeys.me,
      profiles: queryKeys.profiles,
      categories: queryKeys.categories,
      transactions: queryKeys.transactions.all,
      summary: queryKeys.summary.all,
      savings: queryKeys.savings,
      savingsDeposits: queryKeys.savingsDeposits.all,
      goals: queryKeys.goals.all,
      goalDeposits: queryKeys.goalDeposits.all,
    };
    for (const key of Object.values(sections).flat()) queryClient.setQueryData(key, 'data');

    for (const name of Object.keys(sections) as (keyof typeof sections)[]) {
      const found = queryClient.getQueryCache().findAll({ queryKey: prefixes[name] });
      expect(found.map((query) => query.queryKey)).toEqual(sections[name]);
    }
  });
});

describe('чтение', () => {
  function observe(queryFn: () => Promise<unknown>) {
    const observer = new QueryObserver(queryClient, { queryKey: queryKeys.me, queryFn });
    observer.subscribe(() => {});
    return observer;
  }

  test.each(['network', 'timeout', 'bad_response'] as const)(
    'при «нет ответа» (%s) повторяется один раз через секунду',
    async (reason) => {
      const queryFn = jest.fn().mockRejectedValue(new NoResponseError(reason, null));
      const observer = observe(queryFn);

      await jest.advanceTimersByTimeAsync(999);
      expect(queryFn).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(1);
      expect(queryFn).toHaveBeenCalledTimes(2);
      await jest.advanceTimersByTimeAsync(120_000);
      expect(queryFn).toHaveBeenCalledTimes(2);
      expect(observer.getCurrentResult().status).toBe('error');
    },
  );

  test('удачный повтор возвращает данные', async () => {
    const queryFn = jest.fn().mockRejectedValueOnce(noResponse()).mockResolvedValue('data');
    const observer = observe(queryFn);
    await jest.advanceTimersByTimeAsync(1_000);
    expect(observer.getCurrentResult()).toMatchObject({ status: 'success', data: 'data' });
  });

  test.each([
    ['ApiError 500', new ApiError(500, 'internal_error')],
    ['ApiError 401', new ApiError(401, 'unauthorized')],
    ['RequestAbortedError', new RequestAbortedError()],
    ['прочая ошибка', new Error('boom')],
  ])('%s не повторяется', async (_name, error) => {
    const queryFn = jest.fn().mockRejectedValue(error);
    const observer = observe(queryFn);
    await jest.advanceTimersByTimeAsync(120_000);
    expect(queryFn).toHaveBeenCalledTimes(1);
    expect(observer.getCurrentResult().error).toBe(error);
  });

  test('без сети запрос всё равно уходит, восстановление сети запросов не запускает', async () => {
    onlineManager.setOnline(false);
    const queryFn = jest.fn().mockResolvedValue('data');
    observe(queryFn);
    await jest.advanceTimersByTimeAsync(0);
    expect(queryFn).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(60_000);
    onlineManager.setOnline(true);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(queryFn).toHaveBeenCalledTimes(1);
  });
});

describe('запись', () => {
  test.each([
    ['NoResponseError', noResponse()],
    ['ApiError', new ApiError(500, 'internal_error')],
    ['RequestAbortedError', new RequestAbortedError()],
    ['прочая ошибка', new Error('boom')],
  ])('при %s вызывается один раз', async (_name, error) => {
    const mutationFn = jest.fn().mockRejectedValue(error);
    const result = new MutationObserver(queryClient, { mutationFn }).mutate(undefined);
    await expect(result).rejects.toBe(error);
    await jest.advanceTimersByTimeAsync(120_000);
    expect(mutationFn).toHaveBeenCalledTimes(1);
  });

  test('без сети сразу завершается ошибкой и позже сама не уходит', async () => {
    onlineManager.setOnline(false);
    const mutationFn = jest.fn().mockRejectedValue(noResponse());
    const observer = new MutationObserver(queryClient, { mutationFn });
    await expect(observer.mutate(undefined)).rejects.toBeInstanceOf(NoResponseError);
    expect(observer.getCurrentResult()).toMatchObject({ status: 'error', isPaused: false });

    onlineManager.setOnline(true);
    await jest.advanceTimersByTimeAsync(120_000);
    expect(mutationFn).toHaveBeenCalledTimes(1);
  });
});
