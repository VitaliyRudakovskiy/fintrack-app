import { router } from 'expo-router';
import { act, createElement as mockCreateElement, type ComponentProps } from 'react';
import type { ScrollView } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { getCategories } from '@/api/categories';
import { getProfiles } from '@/api/profiles';
import { STALE_TIME_MS } from '@/api/queryClient';
import { SLOW_AFTER_MS, trackRequest } from '@/api/slowRequests';
import { getTransactions, type Transaction } from '@/api/transactions';
import OperationsScreen from '@/app/(tabs)/operations';
import { OperationFiltersProvider } from '@/lib/operationFilters';
import { returnToScreen, useFocusEffectMock as mockFocusEffect } from '@/test-utils/focus';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

type ScrollProps = ComponentProps<typeof ScrollView> & {
  onRefresh: () => Promise<void>;
  onEndReached?: (info: { distanceFromEnd: number }) => void;
};
let mockScroll: ScrollProps;
jest.mock('@/components/ui/RefreshScrollView', () => ({
  RefreshScrollView: (props: ScrollProps) => {
    mockScroll = props;
    return mockCreateElement('ScrollView', null, props.children);
  },
}));
let mockParams: { reveal?: string } = {};
const mockShowDate = jest.fn();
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
  usePeriod: () => ({
    from: '2026-12-01',
    to: '2026-12-31',
    label: 'Декабрь',
    showDate: mockShowDate,
  }),
}));
jest.mock('@/api/useMe', () => ({ useMe: () => ({ data: { id: 1 } }) }));
jest.mock('@/api/categories', () => ({ getCategories: jest.fn() }));
jest.mock('@/api/profiles', () => ({ getProfiles: jest.fn() }));
jest.mock('@/api/transactions', () => ({ getTransactions: jest.fn() }));

const loadCategories = jest.mocked(getCategories);
const loadProfiles = jest.mocked(getProfiles);
const load = jest.mocked(getTransactions);

const CATEGORIES = [{ id: 1, name: 'Подарки', type: 'expense', icon: 'gift', color: '#7A4A7E' }];
const PROFILES = [{ id: 1, name: 'Анна', color: '#8A3B5C' }];
const ERROR = 'Не удалось загрузить';
const EMPTY = 'Здесь появятся расходы и доходы';
const failure = new Error('нет сети');

const operation = (id: number, date: string, fields: Partial<Transaction> = {}) =>
  ({
    id,
    date,
    amount_cents: 100,
    type: 'expense',
    category_id: 1,
    author_id: 1,
    source: 'manual',
    note: '',
    ...fields,
  }) as Transaction;

let server: Transaction[];

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  jest.mocked(router.navigate).mockClear();
  mockParams = {};
  loadCategories.mockReset().mockResolvedValue(CATEGORIES as never);
  loadProfiles.mockReset().mockResolvedValue(PROFILES);
  server = [
    operation(4, '2026-12-30', { note: 'Подарок маме', source: 'savings_spend' }),
    operation(3, '2026-12-29', { source: 'savings_spend' }),
    operation(2, '2026-12-27', { note: 'Аванс', type: 'income', amount_cents: 210000 }),
    operation(1, '2026-12-27'),
  ];
  load
    .mockReset()
    .mockImplementation(async ({ from = '', to = '', offset = 0, limit = 50 } = {}) =>
      server.filter(({ date }) => date >= from && date <= to).slice(offset, offset + limit),
    );
});

afterEach(() => {
  jest.useRealTimers();
});

const show = () =>
  renderScreen(
    <OperationFiltersProvider>
      <OperationsScreen />
    </OperationFiltersProvider>,
  );
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const tap = (container: TestInstance, label: string) =>
  press(byRole(container, 'button').find((node) => node.props.accessibilityLabel === label)!);

/** Расстояние до конца считает сам FlatList, в тестах размеров нет. */
async function scrollToEnd() {
  await act(async () => mockScroll.onEndReached?.({ distanceFromEnd: 0 }));
  await wait(0);
}

test('дни, итоги и подписи строк; нажатие открывает операцию', async () => {
  const { container } = await show();
  for (const text of [
    'Операции',
    'Сегодня',
    'Вчера',
    '27 декабря',
    'Подарок маме, из копилки',
    'Из копилки',
    'Аванс',
    '+2\u00A0099,00',
  ]) {
    expect([text, sees(container, text)]).toEqual([text, true]);
  }
  expect(byRole(container, 'button').map((node) => node.props.accessibilityLabel)).toEqual([
    'Декабрь',
    'Тип',
    'Категория',
    'Кто',
    'Подарки, Подарок маме, из копилки, минус 1 рубль, автор Анна',
    'Подарки, Из копилки, минус 1 рубль, автор Анна',
    'Подарки, Аванс, плюс 2100 рублей, автор Анна',
    'Подарки, минус 1 рубль, автор Анна',
  ]);
  expect(load.mock.calls[0][0]).toEqual({
    from: '2026-12-01',
    to: '2026-12-31',
    offset: 0,
    limit: 100,
  });

  await tap(container, 'Подарки, Аванс, плюс 2100 рублей, автор Анна');
  expect(sees(container, '27 декабря 2026') && sees(container, 'Мой баланс')).toBe(true);
});

test('загрузка: скелеты, пока нет и операций, и категорий', async () => {
  const slow = deferred<never>();
  loadCategories.mockReturnValue(slow.promise);
  const { container } = await show();
  expect(byRole(container, 'progressbar')).toHaveLength(1);
  expect(sees(container, 'Сегодня')).toBe(false);
  expect(sees(container, EMPTY)).toBe(false);
  await act(async () => slow.resolve(CATEGORIES as never));
  await wait(0);
  expect(byRole(container, 'progressbar')).toHaveLength(0);
  expect(sees(container, 'Сегодня')).toBe(true);
});

test('без профилей список виден', async () => {
  loadProfiles.mockRejectedValue(failure);
  const { container } = await show();
  expect(sees(container, 'Аванс')).toBe(true);
  expect(sees(container, ERROR)).toBe(false);
});

test('пусто: «Записать» открывает форму', async () => {
  server = [];
  const { container } = await show();
  expect(sees(container, EMPTY)).toBe(true);
  await tap(container, 'Записать');
  expect(jest.mocked(router.navigate).mock.calls).toEqual([['/operation/new']]);
});

test.each([
  ['операции', load],
  ['категории', loadCategories],
])('не загрузились %s: ошибка, «Повторить» показывает список', async (_name, request) => {
  (request as jest.Mock).mockRejectedValueOnce(failure);
  const { container } = await show();
  expect(sees(container, ERROR)).toBe(true);
  expect(sees(container, EMPTY)).toBe(false);
  await tap(container, 'Повторить');
  await wait(0);
  expect(sees(container, ERROR)).toBe(false);
  expect(sees(container, 'Сегодня')).toBe(true);
});

test('обновление не удалось: прежний список и полоса с повтором', async () => {
  const { container } = await show();
  load.mockRejectedValueOnce(failure);
  await act(async () => mockScroll.onRefresh());
  await wait(0);
  expect(sees(container, ERROR) && sees(container, 'Сегодня')).toBe(true);
  await tap(container, 'Повторить');
  await wait(0);
  expect(sees(container, ERROR)).toBe(false);
});

test('возврат на экран перечитывает только устаревшее', async () => {
  await show();
  const loads = [load, loadCategories, loadProfiles];
  await wait(STALE_TIME_MS - 1000);
  await returnToScreen();
  for (const request of loads) expect(request).toHaveBeenCalledTimes(1);
  await wait(1000);
  await returnToScreen();
  for (const request of loads) expect(request).toHaveBeenCalledTimes(2);
});

test('первый ответ задерживается: одно сообщение, при обновлении его нет', async () => {
  const done = trackRequest();
  const slow = deferred<never>();
  loadCategories.mockReturnValueOnce(slow.promise);
  const { container } = await show();
  await wait(SLOW_AFTER_MS);
  expect(byText(container, 'Сервер запускается, это займёт до минуты')).toHaveLength(1);
  await act(async () => slow.reject(new Error('нет сети')));
  await wait(1);
  expect(byText(container, 'Сервер запускается, это займёт до минуты')).toHaveLength(0);
  // Сама область остаётся: новую диктор не объявил бы.
  expect(byRole(container, 'status')).toHaveLength(1);
  await act(async () => done());
});

describe('подгрузка', () => {
  // 100 строк за 30 декабря и 20 за 29-е.
  beforeEach(() => {
    server = [
      ...Array.from({ length: 100 }, (_, index) => operation(200 - index, '2026-12-30')),
      ...Array.from({ length: 20 }, (_, index) => operation(50 - index, '2026-12-29')),
    ];
  });

  test('итог неполного дня скрыт, следующая страница просит с перекрытием', async () => {
    const { container } = await show();
    expect(sees(container, '−100,00')).toBe(false);
    await scrollToEnd();
    expect(load.mock.calls.map(([filters]) => filters)).toEqual([
      { from: '2026-12-01', to: '2026-12-31', offset: 0, limit: 100 },
      { from: '2026-12-01', to: '2026-12-30', offset: 90, limit: 100 },
    ]);
    expect(sees(container, '−100,00')).toBe(true);
  });

  test('пустой список до загрузки сообщает о конце: лишней страницы нет', async () => {
    const slow = deferred<Transaction[]>();
    load.mockReturnValueOnce(slow.promise);
    await show();
    await act(async () => mockScroll.onEndReached?.({ distanceFromEnd: 0 }));
    await act(async () => slow.resolve(server.slice(0, 100)));
    await wait(0);
    expect(load).toHaveBeenCalledTimes(1);
  });

  test('ошибка подгрузки: загруженное на месте, сама не повторяется', async () => {
    const { container } = await show();
    load.mockRejectedValueOnce(failure);
    await scrollToEnd();
    expect(sees(container, 'Сегодня')).toBe(true);
    expect(byText(container, ERROR)).toHaveLength(1);
    await scrollToEnd();
    expect(load).toHaveBeenCalledTimes(2);
    await tap(container, 'Повторить');
    await wait(0);
    expect(load).toHaveBeenCalledTimes(3);
    expect(sees(container, ERROR)).toBe(false);
  });

  test('последнюю строку удалили: страницы перечитаны, подгрузка продолжена', async () => {
    const { container } = await show();
    server.splice(80, 20);
    await scrollToEnd();
    await wait(0);
    expect(sees(container, ERROR)).toBe(false);
    // Страница с пропуском, перечитанная первая и, если она полная, следующая.
    expect(load.mock.calls.map(([filters]) => filters?.offset)).toEqual([0, 90, 0, 10]);
    expect(sees(container, '−80,00')).toBe(true);
  });

  test('пока список сам перечитывается, полосы ошибки нет', async () => {
    const { container } = await show();
    server.splice(80, 20);
    const slow = deferred<Transaction[]>();
    load.mockImplementationOnce(async () => []).mockReturnValueOnce(slow.promise);
    await scrollToEnd();
    expect(load).toHaveBeenCalledTimes(3);
    expect(sees(container, 'Сегодня')).toBe(true);
    expect(sees(container, ERROR)).toBe(false);
    await act(async () => slow.resolve(server.slice(0, 100)));
    await wait(0);
    expect(sees(container, ERROR)).toBe(false);
    expect(sees(container, '−80,00')).toBe(true);
  });

  test('сам перечитать не смог: после «Повторить» сверху подгрузка продолжается', async () => {
    const { container } = await show();
    server.splice(80, 20);
    load.mockImplementationOnce(async () => []).mockRejectedValueOnce(failure);
    await scrollToEnd();
    expect(byText(container, ERROR)).toHaveLength(1);
    await wait(60_000);
    expect(load).toHaveBeenCalledTimes(3);
    await tap(container, 'Повторить');
    await wait(0);
    expect(sees(container, ERROR)).toBe(false);
    expect(load.mock.calls.map(([filters]) => filters?.offset)).toEqual([0, 90, 0, 0, 10]);
    expect(sees(container, '−80,00')).toBe(true);
  });

  test('список меняется быстрее, чем читается: ошибка, а не пропуск', async () => {
    const { container } = await show();
    const page = server.slice(0, 100);
    load.mockImplementation(async (filters) => (filters?.offset ? [] : page));
    await scrollToEnd();
    expect(byText(container, ERROR)).toHaveLength(1);
    expect(load).toHaveBeenCalledTimes(4);
  });

  test('конец списка во время обновления: подгрузка его дожидается', async () => {
    await show();
    const slow = deferred<Transaction[]>();
    load.mockReturnValueOnce(slow.promise);
    await act(async () => void mockScroll.onRefresh());
    await scrollToEnd();
    expect(load).toHaveBeenCalledTimes(2);
    await act(async () => slow.resolve(server.slice(0, 100)));
    await wait(0);
    expect(load.mock.calls.map(([filters]) => filters?.offset)).toEqual([0, 0, 90]);
  });
});
