import { router } from 'expo-router';
import { act, useEffect as mockUseEffect } from 'react';
import type { TestInstance } from 'test-renderer';

import { getMe } from '@/api/auth';
import { getCategories } from '@/api/categories';
import { queryKeys } from '@/api/keys';
import { getTransactions } from '@/api/transactions';
import { stepsLeft } from '@/components/home/stepsLeft';
import { RecentOperations } from '@/components/home/RecentOperations';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

jest.mock('expo-router', () => ({
  router: { navigate: jest.fn() },
  useFocusEffect: (effect: () => void) => mockUseEffect(effect, [effect]),
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: jest.fn() }) }));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('@/api/auth', () => ({ getMe: jest.fn() }));
jest.mock('@/api/transactions', () => ({ getTransactions: jest.fn() }));
jest.mock('@/api/categories', () => ({ getCategories: jest.fn() }));
jest.mock('@/api/profiles', () => ({ getProfiles: async () => [] }));

const CATEGORY = { id: 1, name: 'Кафе', type: 'expense', icon: 'coffee', color: '#A3541F' };
const operation = (author_id: number) => ({
  id: 3,
  date: '2026-12-30',
  amount_cents: 1840,
  type: 'expense',
  category_id: 1,
  author_id,
  source: 'manual',
  note: '',
});
const BALANCE = 'Внести остаток, Сколько денег у вас сейчас';
const CATEGORIES = 'Выбрать категории, Без них нельзя записать расход';
const EMPTY = 'Здесь появятся расходы и доходы';
const RECENT = 'Последние операции';
const ERROR = 'Не удалось загрузить';

const loadMe = getMe as jest.Mock;
const loadOperations = getTransactions as jest.Mock;
const loadCategories = getCategories as jest.Mock;
/** Операции на сервере: выборка по автору идёт отдельным запросом. */
let operations: ReturnType<typeof operation>[];

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  jest.mocked(router.navigate).mockClear();
  operations = [];
  loadMe.mockReset().mockResolvedValue({ id: 1, balance_cents: 0 });
  loadCategories.mockReset().mockResolvedValue([]);
  loadOperations
    .mockReset()
    .mockImplementation(async ({ author_id }: { author_id?: number }) =>
      operations.filter((item) => author_id === undefined || item.author_id === author_id),
    );
});

afterEach(() => {
  jest.useRealTimers();
});

const show = () => renderScreen(<RecentOperations />);
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const steps = (container: TestInstance) =>
  byRole(container, 'button')
    .map((node) => node.props.accessibilityLabel)
    .filter((label) => label === BALANCE || label === CATEGORIES);
const tap = (container: TestInstance, label: string) =>
  press(byRole(container, 'button').find((node) => node.props.accessibilityLabel === label)!);

test.each([
  [0, [], [], ['openingBalance', 'categories']],
  [0, [], [CATEGORY], ['openingBalance']],
  [0, [operation(1)], [], ['categories']],
  [100, undefined, [], ['categories']],
  [-100, undefined, [CATEGORY], []],
  [0, [operation(1)], [CATEGORY], []],
  [undefined, [], [], null],
  [0, undefined, [], null],
  [0, [], undefined, null],
])('баланс %j, свои %j, категории %j: %j', (balanceCents, own, categories, expected) => {
  expect(stepsLeft({ balanceCents, own, categories })).toEqual(expected);
});

test('первый запуск: только шаги, каждый открывает свой экран', async () => {
  const { container } = await show();
  expect(sees(container, 'С чего начать')).toBe(true);
  expect(steps(container)).toEqual([BALANCE, CATEGORIES]);
  expect([RECENT, EMPTY].filter((text) => sees(container, text))).toEqual([]);
  await tap(container, BALANCE);
  await tap(container, CATEGORIES);
  expect(jest.mocked(router.navigate).mock.calls).toEqual([
    ['/opening-balance'],
    ['/categories/presets'],
  ]);
});

test('операции есть у партнёра: шаг и операции видны вместе', async () => {
  operations = [operation(2)];
  loadCategories.mockResolvedValue([CATEGORY]);
  const { container } = await show();
  await wait(0);
  expect(steps(container)).toEqual([BALANCE]);
  expect(sees(container, RECENT) && sees(container, 'Кафе')).toBe(true);
});

test('выполненные шаги исчезают, остаётся обычная главная', async () => {
  const { container, client } = await show();
  loadMe.mockResolvedValue({ id: 1, balance_cents: 150000 });
  await act(async () => client.invalidateQueries({ queryKey: queryKeys.me }));
  await wait(0);
  expect(steps(container)).toEqual([CATEGORIES]);
  loadCategories.mockResolvedValue([CATEGORY]);
  await act(async () => client.invalidateQueries({ queryKey: queryKeys.categories }));
  await wait(0);
  expect(steps(container)).toEqual([]);
  expect(sees(container, 'С чего начать')).toBe(false);
  expect(sees(container, RECENT) && sees(container, EMPTY)).toBe(true);
});

test.each([
  ['профиль', loadMe],
  ['категории', loadCategories],
  ['свои операции', loadOperations],
])('загружается %s: ни шагов, ни пустого текста', async (name, request) => {
  const slow = deferred<unknown>();
  request.mockImplementation((filters?: { author_id?: number }) =>
    name === 'свои операции' && filters?.author_id === undefined ? [] : slow.promise,
  );
  const { container } = await show();
  expect(byRole(container, 'progressbar')).toHaveLength(1);
  expect(sees(container, RECENT)).toBe(true);
  expect(steps(container)).toEqual([]);
  expect(sees(container, EMPTY)).toBe(false);
});

test('баланс стал нулём: список остаётся на экране, пока ищем свои операции', async () => {
  loadMe.mockResolvedValue({ id: 1, balance_cents: 500 });
  operations = [operation(1)];
  loadCategories.mockResolvedValue([CATEGORY]);
  const { container, client } = await show();
  await wait(0);
  const own = deferred<unknown>();
  loadOperations.mockReturnValue(own.promise);
  loadMe.mockResolvedValue({ id: 1, balance_cents: 0 });
  await act(async () => client.invalidateQueries({ queryKey: queryKeys.me }));
  await wait(0);
  expect(sees(container, 'Кафе')).toBe(true);
  expect(byRole(container, 'progressbar')).toHaveLength(0);
  expect(steps(container)).toEqual([]);
  await act(async () => own.resolve(operations));
  await wait(0);
  expect(sees(container, 'Кафе')).toBe(true);
  expect(steps(container)).toEqual([]);
});

test('свои операции не загрузились: шагов нет, «Повторить» перечитывает их', async () => {
  loadOperations.mockImplementation(async ({ author_id }: { author_id?: number }) => {
    if (author_id) throw new Error('нет сети');
    return [];
  });
  const { container } = await show();
  expect(sees(container, ERROR)).toBe(true);
  expect(steps(container)).toEqual([]);
  expect(sees(container, EMPTY)).toBe(false);
  expect(byRole(container, 'progressbar')).toHaveLength(0);
  loadOperations.mockResolvedValue([]);
  await tap(container, 'Повторить');
  await wait(0);
  expect(sees(container, ERROR)).toBe(false);
  expect(steps(container)).toEqual([BALANCE, CATEGORIES]);
});

test('профиль не загрузился: операции видны без шагов, второй ошибки нет', async () => {
  loadMe.mockRejectedValue(new Error('нет сети'));
  operations = [operation(2)];
  loadCategories.mockResolvedValue([CATEGORY]);
  const { container } = await show();
  await wait(0);
  expect(sees(container, 'Кафе')).toBe(true);
  expect(steps(container)).toEqual([]);
  expect(sees(container, ERROR)).toBe(false);
});

test('обновление не удалось: шаги считаются по прежним данным', async () => {
  const { container, client } = await show();
  loadOperations.mockRejectedValue(new Error('нет сети'));
  await act(async () => client.refetchQueries({ queryKey: queryKeys.transactions.all }));
  await wait(0);
  expect(sees(container, ERROR)).toBe(true);
  expect(steps(container)).toEqual([BALANCE, CATEGORIES]);
});
