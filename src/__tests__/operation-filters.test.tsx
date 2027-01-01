import { router } from 'expo-router';
import {
  act,
  createElement as mockCreateElement,
  useEffect as mockUseEffect,
  type ReactNode,
} from 'react';
import type { TestInstance } from 'test-renderer';

import { getCategories } from '@/api/categories';
import { queryKeys } from '@/api/keys';
import { getTransactions, type Transaction } from '@/api/transactions';
import OperationsScreen from '@/app/(tabs)/operations';
import { formatMoney } from '@/lib/money';
import {
  OperationFiltersProvider,
  useOperationFilters,
  type OperationFilters,
} from '@/lib/operationFilters';
import { useFocusEffectMock as mockFocusEffect } from '@/test-utils/focus';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

type ScrollProps = {
  children: ReactNode;
  onEndReached: (info: { distanceFromEnd: number }) => void;
};
let mockScroll: ScrollProps;
const mockOpened = jest.fn();
jest.mock('@/components/ui/RefreshScrollView', () => ({
  RefreshScrollView: (props: ScrollProps) => {
    mockScroll = props;
    mockUseEffect(() => mockOpened(), []);
    return mockCreateElement('ScrollView', null, props.children);
  },
}));
const mockParams: { reveal?: string } = {};
const mockShowDate = jest.fn();
let mockPeriod = { from: '2026-12-01', to: '2026-12-31' };
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (effect: () => void) => mockFocusEffect(effect),
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/components/ui/Snackbar', () => ({
  useSnackbarOffset: jest.fn(),
  useSnackbar: () => ({ show: jest.fn() }),
}));
jest.mock('@/lib/period', () => ({
  usePeriod: () => ({ ...mockPeriod, label: 'Декабрь', showDate: mockShowDate }),
}));
jest.mock('@/api/categories', () => ({ getCategories: jest.fn() }));
jest.mock('@/api/profiles', () => ({
  getProfiles: async () => [
    { id: 1, name: 'Анна', color: '#8A3B5C' },
    { id: 2, name: 'Максим', color: '#2B5F8A' },
  ],
}));
jest.mock('@/api/transactions', () => ({ getTransactions: jest.fn() }));

const load = jest.mocked(getTransactions);
const loadCategories = jest.mocked(getCategories);
const CATEGORIES = [
  { id: 1, name: 'Досуг', type: 'expense', icon: null, color: null },
  { id: 2, name: 'Зарплата', type: 'income', icon: null, color: null },
] as never;
const PERIOD = { from: '2026-12-01', to: '2026-12-31' };
const PAGE = { offset: 0, limit: 100 };

let server: Transaction[];
let current: ReturnType<typeof useOperationFilters>;
const see = (next: typeof current) => {
  current = next;
};
function Probe() {
  see(useOperationFilters());
  return null;
}

beforeEach(() => {
  mockPeriod = PERIOD;
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  loadCategories.mockReset().mockResolvedValue(CATEGORIES);
  // По 30 операций в день.
  server = Array.from({ length: 300 }, (_, index) => ({
    id: 300 - index,
    date: `2026-12-${String(30 - Math.floor(index / 30)).padStart(2, '0')}`,
    amount_cents: 100 + index,
    type: index % 3 === 0 ? 'income' : 'expense',
    category_id: index % 3 === 0 ? 2 : 1,
    author_id: (index % 2) + 1,
    source: 'manual',
    note: '',
    created_at: '',
  }));
  load.mockReset().mockImplementation(async (query = {}) => {
    const { from = '', to = '', offset = 0, limit = 50, type, category_id, author_id } = query;
    return server
      .filter((item) => item.date >= from && item.date <= to)
      .filter((item) => !type || item.type === type)
      .filter((item) => !category_id || item.category_id === category_id)
      .filter((item) => !author_id || item.author_id === author_id)
      .slice(offset, offset + limit);
  });
});

afterEach(() => {
  jest.useRealTimers();
});

const screen = () => (
  <OperationFiltersProvider>
    <Probe />
    <OperationsScreen />
  </OperationFiltersProvider>
);
const show = () => renderScreen(screen());
const set = async (filters: Partial<OperationFilters>) => {
  await act(async () =>
    current.setFilters({ type: null, categoryId: null, authorId: null, ...filters }),
  );
  await wait(0);
};
const button = (container: TestInstance, label: string) =>
  byRole(container, 'button').find((node) => node.props.accessibilityLabel === label);
const chips = (container: TestInstance) =>
  byRole(container, 'button')
    .slice(1, 4)
    .map(({ props }) => [props.accessibilityLabel, props.accessibilityState?.selected === true]);
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;

test.each<[string, Partial<OperationFilters>, object]>([
  ['нет', {}, {}],
  ['тип', { type: 'income' }, { type: 'income' }],
  ['категория', { categoryId: 1 }, { category_id: 1 }],
  [
    'все три',
    { type: 'expense', categoryId: 1, authorId: 2 },
    { type: 'expense', category_id: 1, author_id: 2 },
  ],
])('фильтры (%s): параметры на всех страницах и итог дня', async (_name, filters, query) => {
  const { container } = await show();
  load.mockClear();
  await set(filters);
  if (Object.keys(query).length > 0) {
    expect(load.mock.calls.map(([params]) => params)).toEqual([{ ...PERIOD, ...PAGE, ...query }]);
  }
  const matches = server.filter(
    (item) =>
      (!filters.type || item.type === filters.type) &&
      (!filters.categoryId || item.category_id === filters.categoryId) &&
      (!filters.authorId || item.author_id === filters.authorId),
  );
  const total = matches
    .filter(({ date }) => date === '2026-12-30')
    .reduce((sum, item) => sum + (item.type === 'income' ? 1 : -1) * item.amount_cents, 0);
  expect(sees(container, formatMoney(total, { sign: true }))).toBe(true);

  load.mockClear();
  await act(async () => mockScroll.onEndReached({ distanceFromEnd: 0 }));
  await wait(0);
  if (matches.length < 100) {
    expect(load).not.toHaveBeenCalled();
  } else {
    expect(load).toHaveBeenCalledTimes(1);
    expect(load.mock.calls[0][0]).toMatchObject({ from: PERIOD.from, limit: 100, ...query });
  }
});

test('выбранное в панели видно на чипах и в запросе', async () => {
  const { container } = await show();
  expect(chips(container)).toEqual([
    ['Тип', false],
    ['Категория', false],
    ['Кто', false],
  ]);
  await press(button(container, 'Кто')!);
  for (const label of ['Расходы', 'Максим', 'Показать']) await press(button(container, label)!);
  await wait(1000);
  expect(chips(container)).toEqual([
    ['Расходы', true],
    ['Категория', false],
    ['Максим', true],
  ]);
  expect(load.mock.lastCall?.[0]).toEqual({ ...PERIOD, ...PAGE, type: 'expense', author_id: 2 });
});

test('с другим фильтром список начинается сверху, с тем же остаётся на месте', async () => {
  const { rerender } = await show();
  await set({ type: 'income' });
  await set({});
  // Оба списка уже в кэше: без нового ключа прокрутка осталась бы прежней.
  mockOpened.mockClear();
  await rerender(screen());
  await set({});
  expect(mockOpened).not.toHaveBeenCalled();
  await set({ type: 'income' });
  expect(mockOpened).toHaveBeenCalledTimes(1);
});

test('пока новый список грузится, чипы на месте, вместо строк скелеты', async () => {
  const { container } = await show();
  const slow = deferred<Transaction[]>();
  load.mockReturnValueOnce(slow.promise);
  await set({ type: 'income' });
  expect(chips(container)[0]).toEqual(['Доходы', true]);
  expect(byRole(container, 'progressbar')).toHaveLength(1);
  await act(async () => slow.resolve([]));
  await wait(0);
  expect(sees(container, 'Здесь появятся расходы и доходы')).toBe(false);
  expect(button(container, 'Записать')).toBeUndefined();
});

describe('ничего не нашлось', () => {
  const TITLE = 'За эти даты ничего не нашлось';
  const FILTERED = 'Уберите часть фильтров или выберите другой период.';
  const PERIOD_ONLY = 'Выберите другой период.';
  const START = 'Здесь появятся расходы и доходы';
  const TEXTS = [TITLE, FILTERED, PERIOD_ONLY, START];
  const november = { from: '2026-11-01', to: '2026-11-30' };
  const half = { from: '2026-12-01', to: '2026-12-15' };

  test.each<[string, typeof PERIOD, Partial<OperationFilters>, string[], string | undefined]>([
    ['фильтры, текущий месяц', PERIOD, { type: 'income' }, [TITLE, FILTERED], 'Сбросить фильтры'],
    ['фильтры, другой месяц', november, { authorId: 2 }, [TITLE, FILTERED], 'Сбросить фильтры'],
    ['другой месяц', november, {}, [TITLE, PERIOD_ONLY], undefined],
    ['часть текущего месяца', half, {}, [TITLE, PERIOD_ONLY], undefined],
    ['текущий месяц', PERIOD, {}, [START], 'Записать'],
  ])('%s', async (_name, period, filters, texts, action) => {
    server = [];
    mockPeriod = period;
    const { container } = await show();
    await set(filters);
    expect(TEXTS.filter((text) => sees(container, text))).toEqual(texts);
    for (const label of ['Сбросить фильтры', 'Записать']) {
      expect([label, button(container, label) !== undefined]).toEqual([label, label === action]);
    }
    // Чипы остаются рабочими.
    await press(byRole(container, 'button')[1]);
    expect(button(container, 'Показать')).toBeDefined();
  });

  test('сброс убирает фильтры, период прежний', async () => {
    server = server.filter(({ type }) => type === 'expense');
    const { container } = await show();
    await set({ type: 'income', authorId: 2 });
    await press(button(container, 'Сбросить фильтры')!);
    await wait(0);
    expect(current.filters).toEqual({ type: null, categoryId: null, authorId: null });
    expect(load.mock.calls.every(([query]) => query?.from === PERIOD.from)).toBe(true);
    expect(sees(container, '30 декабря') || sees(container, 'Сегодня')).toBe(true);
    expect(mockShowDate).not.toHaveBeenCalled();
    expect(sees(container, TITLE)).toBe(false);
  });

  test('пустой список не обновился: только ошибка', async () => {
    server = [];
    const { container, client } = await show();
    expect(sees(container, START)).toBe(true);
    load.mockRejectedValue(new Error('нет сети'));
    await act(async () => void client.invalidateQueries());
    await wait(0);
    expect(sees(container, 'Не удалось загрузить')).toBe(true);
    expect(TEXTS.filter((text) => sees(container, text))).toEqual([]);
  });

  test('загрузка и ошибка: о пустоте ни слова', async () => {
    const { container } = await show();
    load.mockReturnValueOnce(new Promise(() => {}));
    await set({ type: 'income' });
    expect(TEXTS.filter((text) => sees(container, text))).toEqual([]);
    load.mockRejectedValueOnce(new Error('нет сети'));
    await set({ type: 'expense' });
    expect(sees(container, 'Не удалось загрузить')).toBe(true);
    expect(TEXTS.filter((text) => sees(container, text))).toEqual([]);
  });
});

describe('после записи с неизвестным исходом', () => {
  afterEach(() => {
    delete mockParams.reveal;
  });

  test('фильтры сняты, месяц операции открыт, параметр убран', async () => {
    const { container, rerender } = await show();
    await set({ type: 'expense', categoryId: 1 });
    expect(button(container, 'Тип')).toBeUndefined();
    mockParams.reveal = '2026-11-20';
    await rerender(screen());
    await wait(0);
    expect(button(container, 'Тип')).toBeDefined();
    expect(mockShowDate.mock.calls).toEqual([['2026-11-20']]);
    expect(jest.mocked(router.setParams).mock.calls).toEqual([[{ reveal: undefined }]]);
  });
});

test('категорию удалили: фильтр снят, остальные на месте', async () => {
  const { client } = await show();
  await set({ type: 'expense', categoryId: 1, authorId: 2 });
  const slow = deferred<never>();
  loadCategories.mockReturnValueOnce(slow.promise);
  await act(async () => void client.invalidateQueries({ queryKey: queryKeys.categories }));
  expect(current.filters.categoryId).toBe(1);
  await act(async () => slow.resolve([] as never));
  await wait(0);
  expect(current.filters).toEqual({ type: 'expense', categoryId: null, authorId: 2 });
});

test('категория новее списка: пока он перечитывается, фильтр не снят', async () => {
  const { container, client } = await show();
  const slow = deferred<never>();
  loadCategories.mockReturnValue(slow.promise);
  await act(async () => void client.invalidateQueries({ queryKey: queryKeys.categories }));
  await set({ categoryId: 9 });
  expect(chips(container)[1]).toEqual(['Категория', true]);
  await act(async () =>
    slow.resolve([{ id: 9, name: 'Ремонт', type: 'expense', icon: null, color: null }] as never),
  );
  await wait(0);
  expect(chips(container)[1]).toEqual(['Ремонт', true]);
});
