import { router } from 'expo-router';
import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { getGoals, type Goal } from '@/api/goals';
import { queryKeys } from '@/api/keys';
import { STALE_TIME_MS } from '@/api/queryClient';
import { getSavings } from '@/api/savings';
import HomeScreen from '@/app/(tabs)/index';
import SavingsScreen from '@/app/(tabs)/savings';
import { returnToScreen, useFocusEffectMock as mockFocusEffect } from '@/test-utils/focus';
import { byRole, byText, flatStyle, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

jest.mock('expo-router', () => ({
  router: { navigate: jest.fn() },
  useFocusEffect: (effect: () => void) => mockFocusEffect(effect),
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/components/ui/Snackbar', () => ({
  useSnackbar: () => ({ show: jest.fn() }),
  useSnackbarOffset: jest.fn(),
}));
jest.mock('@/api/savings', () => ({
  getSavings: jest.fn(),
  getSavingsDeposits: async () => [],
}));
jest.mock('@/api/goals', () => ({ getGoals: jest.fn() }));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('@/api/auth', () => ({ getMe: () => new Promise(() => {}) }));
jest.mock('@/api/categories', () => ({ getCategories: () => new Promise(() => {}) }));
jest.mock('@/api/profiles', () => ({ getProfiles: () => new Promise(() => {}) }));
jest.mock('@/api/transactions', () => ({ getTransactions: () => new Promise(() => {}) }));

const load = jest.mocked(getGoals);
const navigate = jest.mocked(router.navigate);
const ERROR = 'Не удалось загрузить';
const EMPTY = 'Целей пока нет';
const SAVINGS_SUM = '3\u00A0450,00';

const goal = (id: number, current: number, target: number | null, name = `Цель ${id}`): Goal =>
  ({ id, name, current_cents: current, target_cents: target, status: 'active' }) as Goal;
const closed = (id: number): Goal => ({ ...goal(id, 90000, 90000), status: 'archived' });
const GOALS = [
  goal(1, 230000, 450000, 'Отпуск'),
  goal(2, 124000, 300000, 'Ноутбук'),
  goal(3, 54000, null, 'Ремонт кухни'),
  closed(4),
];

beforeEach(() => {
  jest.useFakeTimers();
  navigate.mockClear();
  load.mockReset().mockResolvedValue(GOALS);
  jest.mocked(getSavings).mockResolvedValue({ balance_cents: 345000, updated_at: '' });
});

afterEach(() => {
  jest.useRealTimers();
});

const show = () => renderScreen(<SavingsScreen />);
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const labels = (container: TestInstance) =>
  byRole(container, 'button').map((node) => node.props.accessibilityLabel as string);
const find = (container: TestInstance, label: string) =>
  byRole(container, 'button').find((node) => node.props.accessibilityLabel === label)!;
const skeletons = (container: TestInstance) => byRole(container, 'progressbar').length;

test('сумма активных целей, строки в порядке API', async () => {
  const { container } = await show();
  for (const text of ['Накоплено 4\u00A0080,00', 'из 4\u00A0500,00', 'Без суммы', '540,00']) {
    expect([text, sees(container, text)]).toEqual([text, true]);
  }
  expect(labels(container).slice(-5)).toEqual([
    'Новая цель',
    'Отпуск, 2300 рублей, из 4500 рублей',
    'Ноутбук, 1240 рублей, из 3000 рублей',
    'Ремонт кухни, 540 рублей, Без суммы',
    'Закрытые цели, 1',
  ]);
});

test('та же сумма на Главной', async () => {
  const { container } = await renderScreen(<HomeScreen />);
  expect(sees(container, '3 цели') && sees(container, '4\u00A0080,00')).toBe(true);
});

test.each([
  ['Новая цель', '/goals/new'],
  ['Ноутбук, 1240 рублей, из 3000 рублей', '/goals/2'],
  ['Закрытые цели, 1', '/goals/closed'],
])('«%s» открывает %s', async (label, path) => {
  const { container } = await show();
  await press(find(container, label));
  expect(navigate.mock.calls).toEqual([[path]]);
});

test('закрытых нет: ссылки нет; их количество', async () => {
  load.mockResolvedValueOnce(GOALS.slice(0, 3));
  const { container, client } = await show();
  expect(labels(container).some((label) => label.startsWith('Закрытые'))).toBe(false);
  load.mockResolvedValueOnce([...GOALS, closed(5)]);
  await act(async () => client.refetchQueries({ queryKey: queryKeys.goals.list }));
  await wait(0);
  expect(find(container, 'Закрытые цели, 2')).toBeDefined();
});

test.each([
  ['денег нет', 0, 300000, ['0%']],
  ['часть', 75000, 300000, ['25%']],
  ['ровно', 300000, 300000, ['100%']],
  ['больше цели', 450000, 300000, ['100%']],
  ['отменили больше, чем есть', -5000, 300000, ['0%']],
  ['без суммы', 5000, null, []],
])('полоса накопления: %s', async (_name, current, target, widths) => {
  load.mockResolvedValue([goal(1, current, target)]);
  const { container } = await show();
  const bars = container.queryAll((node) => node.props.testID === 'goal-progress');
  expect(bars.map((bar) => flatStyle(bar).width)).toEqual(widths);
});

test('загрузка: скелет суммы и строк, цель создать можно', async () => {
  const slow = deferred<Goal[]>();
  load.mockReturnValue(slow.promise);
  const { container } = await show();
  expect(skeletons(container)).toBe(2);
  expect(sees(container, 'Цели') && !sees(container, EMPTY)).toBe(true);
  expect(find(container, 'Новая цель')).toBeDefined();
  await act(async () => slow.resolve(GOALS));
  await wait(0);
  expect(skeletons(container)).toBe(0);
});

test.each([
  ['целей нет совсем', [], false],
  ['все закрыты', [closed(4)], true],
])('пусто: %s', async (_name, goals, hasClosed) => {
  load.mockResolvedValue(goals);
  const { container } = await show();
  expect(sees(container, EMPTY)).toBe(true);
  expect(container.queryAll((node) => /^Накоплено/.test(node.children.join('')))).toHaveLength(0);
  expect(find(container, 'Закрытые цели, 1') !== undefined).toBe(hasClosed);
});

test('цели не загрузились: копилка видна, «Повторить» загружает', async () => {
  load.mockRejectedValueOnce(new Error('нет сети'));
  const { container } = await show();
  expect(byText(container, ERROR)).toHaveLength(1);
  expect(sees(container, SAVINGS_SUM)).toBe(true);
  expect(skeletons(container)).toBe(0);
  await press(find(container, 'Повторить'));
  await wait(0);
  expect(sees(container, ERROR)).toBe(false);
  expect(sees(container, 'Ноутбук')).toBe(true);
});

test('цели не обновились: прежние строки под полосой ошибки', async () => {
  const { container, client } = await show();
  load.mockRejectedValueOnce(new Error('нет сети'));
  await act(async () => client.refetchQueries({ queryKey: queryKeys.goals.list }));
  await wait(0);
  expect(sees(container, ERROR) && sees(container, 'Ноутбук')).toBe(true);
});

test('цели перечитываются жестом и при возврате на экран', async () => {
  const { container } = await show();
  const [scroll] = container.queryAll((node) => 'refreshControl' in node.props);
  await act(async () => scroll.props.refreshControl.props.onRefresh());
  await wait(STALE_TIME_MS);
  expect(load).toHaveBeenCalledTimes(2);
  await returnToScreen();
  expect(load).toHaveBeenCalledTimes(3);
});
