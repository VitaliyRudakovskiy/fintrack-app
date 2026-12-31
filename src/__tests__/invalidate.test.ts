import { QueryObserver, type QueryFunction, type QueryKey } from '@tanstack/react-query';

import { invalidateAfter, type WriteKind } from '@/api/invalidate';
import { queryKeys } from '@/api/keys';
import { queryClient } from '@/api/queryClient';

const SECTIONS = {
  me: queryKeys.me,
  profiles: queryKeys.profiles,
  categories: queryKeys.categories,
  transactions: queryKeys.transactions.list({ limit: 50 }),
  summary: queryKeys.summary.range('2026-12-01', '2026-12-31'),
  savings: queryKeys.savings,
  savingsDeposits: queryKeys.savingsDeposits.list({ limit: 50 }),
  goals: queryKeys.goals.list,
  goalDeposits: queryKeys.goalDeposits.byGoal(7, { limit: 50 }),
} satisfies Record<string, QueryKey>;

type Section = keyof typeof SECTIONS;

const names = Object.keys(SECTIONS) as Section[];

const EXPECTED: Record<WriteKind, Section[]> = {
  transaction: ['me', 'transactions', 'summary'],
  savingsDeposit: ['me', 'savings', 'savingsDeposits'],
  savingsSpend: ['transactions', 'summary', 'savings'],
  goalDeposit: ['me', 'goals', 'goalDeposits'],
  goalArchive: ['goals'],
  goal: ['goals'],
  category: ['categories', 'summary'],
  openingBalance: ['me'],
};

const cases = Object.entries(EXPECTED) as [WriteKind, Section[]][];

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const unsubscribes: (() => void)[] = [];

function observe(queryKey: QueryKey, queryFn: QueryFunction) {
  const observer = new QueryObserver(queryClient, { queryKey, queryFn });
  unsubscribes.push(observer.subscribe(() => {}));
  return observer;
}

afterEach(() => {
  unsubscribes.splice(0).forEach((unsubscribe) => unsubscribe());
  queryClient.clear();
});

test('видов записи восемь', () => {
  expect(cases).toHaveLength(8);
});

test.each(cases)('%s перезапрашивает активные данные: %j', async (kind, expected) => {
  const queryFn = jest.fn(async ({ queryKey }: { queryKey: QueryKey }) => queryKey[0]);
  for (const name of names) {
    queryClient.setQueryData(SECTIONS[name], 'old');
    observe(SECTIONS[name], queryFn);
  }
  expect(queryFn).not.toHaveBeenCalled();

  await invalidateAfter(kind);

  const requested = queryFn.mock.calls.map(([{ queryKey }]) => queryKey[0]);
  expect(requested.sort()).toEqual([...expected].sort());
  for (const name of names) {
    expect(queryClient.getQueryData(SECTIONS[name])).toBe(expected.includes(name) ? name : 'old');
  }
});

test.each(cases)('%s помечает неактивные данные устаревшими без запроса: %j', async (kind, expected) => {
  const queryFn = jest.fn(async () => 'data');
  for (const name of names) {
    await queryClient.prefetchQuery({ queryKey: SECTIONS[name], queryFn });
  }
  queryFn.mockClear();

  await invalidateAfter(kind);

  const invalidated = names.filter(
    (name) => queryClient.getQueryState(SECTIONS[name])?.isInvalidated,
  );
  expect(invalidated).toEqual(expected.toSorted((a, b) => names.indexOf(a) - names.indexOf(b)));
  expect(queryFn).not.toHaveBeenCalled();
});

test.each([
  ['первая загрузка', undefined],
  ['фоновое обновление', 'cached'],
])('%s, начатая до записи, не выдаётся за свежую', async (_name, cached) => {
  const before = deferred<string>();
  const queryFn = jest.fn().mockReturnValueOnce(before.promise).mockResolvedValueOnce('after');
  if (cached) queryClient.setQueryData(queryKeys.me, cached, { updatedAt: 1 });
  const observer = observe(queryKeys.me, queryFn);
  expect(queryFn).toHaveBeenCalledTimes(1);

  await invalidateAfter('openingBalance');
  before.resolve('before');
  await before.promise;

  expect(queryFn).toHaveBeenCalledTimes(2);
  expect(observer.getCurrentResult()).toMatchObject({ data: 'after', status: 'success' });
});

test('медленный раздел не задерживает обновление остальных', async () => {
  const slow = deferred<string>();
  const queryFn = jest.fn(({ queryKey }: { queryKey: QueryKey }) =>
    queryKey[0] === 'me' ? slow.promise : Promise.resolve('new'),
  );
  for (const name of EXPECTED.transaction) {
    queryClient.setQueryData(SECTIONS[name], 'old');
    observe(SECTIONS[name], queryFn);
  }

  const done = invalidateAfter('transaction');
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(queryClient.getQueryData(SECTIONS.summary)).toBe('new');
  expect(queryClient.getQueryData(SECTIONS.me)).toBe('old');
  slow.resolve('new');
  await done;
  expect(queryClient.getQueryData(SECTIONS.me)).toBe('new');
});

test('неудачное обновление не отклоняет результат и оставляет прежние данные', async () => {
  queryClient.setQueryData(queryKeys.me, 'old');
  const queryFn = jest.fn().mockRejectedValue(new Error('boom'));
  observe(queryKeys.me, queryFn);

  await expect(invalidateAfter('openingBalance')).resolves.toBeUndefined();
  expect(queryFn).toHaveBeenCalledTimes(1);
  expect(queryClient.getQueryData(queryKeys.me)).toBe('old');
});
