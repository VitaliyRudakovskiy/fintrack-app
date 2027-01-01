import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot } from 'test-renderer';

import { getCategories, type Category, type TransactionType } from '@/api/categories';
import { queryKeys } from '@/api/keys';
import { getTransactions, type Transaction } from '@/api/transactions';
import { useOrderedCategories } from '@/api/useOrderedCategories';
import { orderCategories, visibleTiles } from '@/lib/categoryOrder';

jest.mock('@/api/categories', () => ({ getCategories: jest.fn() }));
jest.mock('@/api/transactions', () => ({ getTransactions: jest.fn() }));

const loadCategories = jest.mocked(getCategories);
const loadTransactions = jest.mocked(getTransactions);

const category = (id: number, type: TransactionType = 'expense', name = `Категория ${id}`) =>
  ({ id, type, name, icon: null, color: null, created_at: '', updated_at: '' }) satisfies Category;
const CATEGORIES = [category(1), category(2), category(3, 'income'), category(4), category(5)];

/** По операции на каждый id. */
const operations = (...ids: number[]) =>
  ids.map((category_id, id) => ({ id, category_id }) as Transaction);

const ids = (list: readonly { id: number }[] | undefined) => list?.map(({ id }) => id);

describe('orderCategories', () => {
  const counts = new Map([
    [5, 3],
    [2, 1],
    [4, 1],
    [3, 9],
  ]);

  test('только нужный тип, частые первыми, равные и новые в порядке API', () => {
    expect(ids(orderCategories(CATEGORIES, 'expense', counts))).toEqual([5, 2, 4, 1]);
    expect(ids(orderCategories(CATEGORIES, 'income', counts))).toEqual([3]);
  });

  test('без операций порядок API, исходный список не меняется', () => {
    expect(ids(orderCategories(CATEGORIES, 'expense', new Map()))).toEqual([1, 2, 4, 5]);
    orderCategories(CATEGORIES, 'expense', counts);
    expect(ids(CATEGORIES)).toEqual([1, 2, 3, 4, 5]);
  });
});

test.each([
  ['ничего не выбрано', null, 3, [1, 2, 3]],
  ['выбранная видна и так', 2, 3, [1, 2, 3]],
  ['выбранная видна последней', 3, 3, [1, 2, 3]],
  ['выбранная дальше: встаёт на последнее место', 5, 3, [1, 2, 5]],
  ['выбранной нет в списке', 99, 3, [1, 2, 3]],
  ['категорий меньше, чем мест', 5, 7, [1, 2, 3, 4, 5]],
  ['одно место', 5, 1, [5]],
  ['мест нет', 5, 0, []],
  ['мест меньше нуля', 5, -1, []],
])('visibleTiles: %s', (_name, selected, count, expected) => {
  const list = [1, 2, 3, 4, 5].map((id) => ({ id }));
  expect(ids(visibleTiles(list, selected, count))).toEqual(expected);
});

describe('useOrderedCategories', () => {
  let client: QueryClient;
  let result: ReturnType<typeof useOrderedCategories>;
  const roots: ReturnType<typeof createRoot>[] = [];

  function Probe({ type }: { type: TransactionType }) {
    result = useOrderedCategories(type);
    return null;
  }

  const wait = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));

  async function open(type: TransactionType = 'expense') {
    const root = createRoot();
    roots.push(root);
    const render = (next: TransactionType) =>
      act(async () =>
        root.render(
          <QueryClientProvider client={client}>
            <Probe type={next} />
          </QueryClientProvider>,
        ),
      );
    await render(type);
    await wait(0);
    return { render, close: () => act(async () => root.unmount()) };
  }

  function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (error: Error) => void;
    const promise = new Promise<T>((onResolve, onReject) => {
      resolve = onResolve;
      reject = onReject;
    });
    return { promise, resolve, reject };
  }

  const LIST = queryKeys.transactions.list({ limit: 100 });

  beforeEach(() => {
    jest.useFakeTimers();
    client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
    loadCategories.mockReset().mockResolvedValue(CATEGORIES);
    loadTransactions.mockReset().mockResolvedValue(operations(5, 5, 4));
  });

  afterEach(async () => {
    for (const root of roots.splice(0)) await act(async () => root.unmount());
    client.clear();
    jest.useRealTimers();
  });

  test('частые в последних 100 операциях первыми', async () => {
    await open();
    expect(result).toMatchObject({ isPending: false, isError: false });
    expect(ids(result.categories)).toEqual([5, 4, 1, 2]);
    expect(loadTransactions.mock.calls).toEqual([[{ limit: 100 }, expect.any(AbortSignal)]]);
    expect(loadCategories.mock.calls).toEqual([[expect.any(AbortSignal)]]);
  });

  test('до ответа с операциями списка нет: плитки не переставятся', async () => {
    const operationsLater = deferred<Transaction[]>();
    loadTransactions.mockReturnValue(operationsLater.promise);
    await open();
    expect(result).toMatchObject({ categories: undefined, isPending: true, isError: false });
    operationsLater.resolve(operations(4));
    await wait(0);
    expect(ids(result.categories)).toEqual([4, 1, 2, 5]);
  });

  test.each([
    ['операций нет', () => loadTransactions.mockResolvedValue([])],
    ['операции не загрузились', () => loadTransactions.mockRejectedValue(new Error('boom'))],
  ])('%s: порядок API без ошибки', async (_name, prepare) => {
    prepare();
    await open();
    expect(ids(result.categories)).toEqual([1, 2, 4, 5]);
    expect(result).toMatchObject({ isPending: false, isError: false });
  });

  test('категории не загрузились: ошибка, повтор по refetch', async () => {
    loadCategories.mockRejectedValueOnce(new Error('boom'));
    await open();
    expect(result).toMatchObject({ categories: undefined, isPending: false, isError: true });
    await act(async () => result.refetch());
    await wait(0);
    expect(ids(result.categories)).toEqual([5, 4, 1, 2]);
    expect(result.isError).toBe(false);
  });

  test('новые операции не меняют порядок на открытом экране, но меняют на следующем', async () => {
    const screen = await open();
    loadTransactions.mockResolvedValue(operations(1, 1, 1));
    await act(async () => void client.invalidateQueries({ queryKey: queryKeys.transactions.all }));
    await wait(0);
    expect(loadTransactions).toHaveBeenCalledTimes(2);
    expect(ids(result.categories)).toEqual([5, 4, 1, 2]);

    await screen.close();
    await open();
    expect(ids(result.categories)).toEqual([1, 2, 4, 5]);
  });

  test('правка категорий видна сразу, порядок остаётся', async () => {
    await open();
    await act(async () =>
      client.setQueryData(queryKeys.categories, [
        category(1),
        category(6),
        category(4, 'expense', 'Кафе'),
        category(5),
      ]),
    );
    await wait(0);
    expect(ids(result.categories)).toEqual([5, 4, 1, 6]);
    expect(result.categories?.[1].name).toBe('Кафе');
  });

  test('смена типа берёт те же частоты', async () => {
    loadCategories.mockResolvedValue([category(3, 'income'), category(7, 'income'), category(1)]);
    loadTransactions.mockResolvedValue(operations(7, 1));
    const { render } = await open('expense');
    expect(ids(result.categories)).toEqual([1]);
    client.setQueryData(LIST, operations(3, 3, 3));
    await render('income');
    expect(ids(result.categories)).toEqual([7, 3]);
  });

  test('устаревший кэш операций ждёт ответа, свежий используется сразу', async () => {
    client.setQueryData(LIST, operations(1), { updatedAt: Date.now() - 60_000 });
    const answer = deferred<Transaction[]>();
    loadTransactions.mockReturnValue(answer.promise);
    const screen = await open();
    expect(result.categories).toBeUndefined();
    answer.resolve(operations(4));
    await wait(0);
    expect(ids(result.categories)).toEqual([4, 1, 2, 5]);
    await screen.close();

    await open();
    expect(loadTransactions).toHaveBeenCalledTimes(1);
    expect(ids(result.categories)).toEqual([4, 1, 2, 5]);
  });

  test('экран закрыт раньше 3 с: таймера не остаётся', async () => {
    loadTransactions.mockReturnValue(new Promise(() => {}));
    const start = jest.spyOn(globalThis, 'setTimeout');
    const stop = jest.spyOn(globalThis, 'clearTimeout');
    const { close } = await open();
    const index = start.mock.calls.findIndex(([, ms]) => ms === 3_000);
    const timer = start.mock.results[index].value;
    expect(stop).not.toHaveBeenCalledWith(timer);
    await close();
    expect(stop).toHaveBeenCalledWith(timer);
  });

  test.each([
    ['кэша нет: порядок API', undefined, [1, 2, 4, 5]],
    ['есть старый кэш: порядок по нему', operations(2), [2, 1, 4, 5]],
  ])('ответа нет 3 с, %s; поздний ответ его не меняет', async (_name, cached, expected) => {
    if (cached) client.setQueryData(LIST, cached, { updatedAt: Date.now() - 60_000 });
    const answer = deferred<Transaction[]>();
    loadTransactions.mockReturnValue(answer.promise);
    await open();
    await wait(2_999);
    expect(result).toMatchObject({ categories: undefined, isPending: true });
    await wait(1);
    expect(ids(result.categories)).toEqual(expected);
    answer.resolve(operations(5, 5));
    await wait(0);
    expect(ids(result.categories)).toEqual(expected);
  });
});
