import { router } from 'expo-router';
import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import type { Deposit } from '@/api/deposits';
import { queryKeys } from '@/api/keys';
import { STALE_TIME_MS } from '@/api/queryClient';
import { getSavings, getSavingsDeposits } from '@/api/savings';
import { SLOW_AFTER_MS, trackRequest } from '@/api/slowRequests';
import SavingsScreen from '@/app/(tabs)/savings';
import { returnToScreen, useFocusEffectMock as mockFocusEffect } from '@/test-utils/focus';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

jest.mock('expo-router', () => ({
  router: { navigate: jest.fn() },
  useFocusEffect: (effect: () => void) => mockFocusEffect(effect),
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbarOffset: jest.fn() }));
jest.mock('@/api/goals', () => ({ getGoals: async () => [] }));
jest.mock('@/api/savings', () => ({ getSavings: jest.fn(), getSavingsDeposits: jest.fn() }));

const loadSavings = jest.mocked(getSavings);
const loadDeposits = jest.mocked(getSavingsDeposits);
const navigate = jest.mocked(router.navigate);

const deposit = (created_at: string) => ({ id: 1, amount_cents: 50000, created_at }) as Deposit;
const SAVINGS = { balance_cents: 345000, updated_at: '' };
const SUM = '3\u00A0450,00';
const LAST = '20 декабря, 500,00';
const ERROR = 'Не удалось загрузить';
const failure = new Error('нет сети');

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  navigate.mockClear();
  loadSavings.mockReset().mockResolvedValue(SAVINGS);
  loadDeposits.mockReset().mockResolvedValue([deposit('2026-12-20T09:00:00Z')]);
});

afterEach(() => {
  jest.useRealTimers();
});

const show = () => renderScreen(<SavingsScreen />);
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const find = (container: TestInstance, label: string) =>
  byRole(container, 'button').find((node) => node.props.accessibilityLabel === label)!;
const isDisabled = (container: TestInstance, label: string) =>
  find(container, label).props.accessibilityState?.disabled === true;

test('сумма и последнее пополнение', async () => {
  const { container } = await show();
  for (const text of ['Общая копилка, BYN', SUM, 'Пополнения', LAST]) {
    expect([text, sees(container, text)]).toEqual([text, true]);
  }
  expect(loadDeposits.mock.calls[0][0]).toEqual({ limit: 1 });
  expect(byRole(container, 'progressbar')).toHaveLength(0);
});

test.each([
  ['Пополнить', '/deposit'],
  ['Потратить', '/operation/new?source=savings'],
  ['Пополнения, 20 декабря, 500 рублей', '/savings/deposits'],
])('«%s» открывает %s', async (label, path) => {
  const { container } = await show();
  await press(find(container, label));
  expect(navigate.mock.calls).toEqual([[path]]);
});

test.each([
  ['2026-12-20T22:30:00Z', '21 декабря, 500,00'],
  ['2025-12-31T20:30:00Z', '31 декабря 2025, 500,00'],
  ['2025-12-31T22:30:00Z', '1 января, 500,00'],
  ['2026-12-29T22:30:00Z', 'Сегодня, 500,00'],
  ['2026-12-29T20:30:00Z', 'Вчера, 500,00'],
])('дата по Минску: %s это «%s»', async (createdAt, text) => {
  loadDeposits.mockResolvedValue([deposit(createdAt)]);
  const { container } = await show();
  expect(sees(container, text)).toBe(true);
});

test('пополнений не было: строка без даты нажимается', async () => {
  loadDeposits.mockResolvedValue([]);
  const { container } = await show();
  expect(byRole(container, 'progressbar')).toHaveLength(0);
  await press(find(container, 'Пополнения'));
  expect(navigate.mock.calls).toEqual([['/savings/deposits']]);
});

test('в пустой копилке тратить нечего, пополнить можно', async () => {
  loadSavings.mockResolvedValue({ ...SAVINGS, balance_cents: 0 });
  const { container } = await show();
  expect(isDisabled(container, 'Потратить')).toBe(true);
  expect(isDisabled(container, 'Пополнить')).toBe(false);
  await press(find(container, 'Потратить'));
  expect(navigate).not.toHaveBeenCalled();
});

test('загрузка: у каждой части свой скелет, сумма неизвестна и потратить нельзя', async () => {
  const slowSavings = deferred<typeof SAVINGS>();
  const slowDeposits = deferred<Deposit[]>();
  loadSavings.mockReturnValue(slowSavings.promise);
  loadDeposits.mockReturnValue(slowDeposits.promise);
  const { container } = await show();
  expect(byRole(container, 'progressbar')).toHaveLength(2);
  expect(isDisabled(container, 'Потратить')).toBe(true);
  await act(async () => slowSavings.resolve(SAVINGS));
  await wait(0);
  expect(sees(container, SUM)).toBe(true);
  expect(byRole(container, 'progressbar')).toHaveLength(1);
  expect(isDisabled(container, 'Потратить')).toBe(false);
});

describe.each([
  ['сумма', loadSavings, SUM, LAST],
  ['история', loadDeposits, LAST, SUM],
] as const)('%s не загрузилась', (name, request, own, other) => {
  const load = request as jest.Mock;

  test('вторая часть на месте, «Повторить» загружает', async () => {
    load.mockRejectedValueOnce(failure);
    const { container } = await show();
    expect(byText(container, ERROR)).toHaveLength(1);
    expect(byRole(container, 'progressbar')).toHaveLength(0);
    expect(sees(container, own)).toBe(false);
    expect(sees(container, other)).toBe(true);
    await press(find(container, 'Повторить'));
    await wait(0);
    expect(sees(container, own)).toBe(true);
    expect(sees(container, ERROR)).toBe(false);
  });

  test('при обновлении прежнее значение остаётся', async () => {
    const { container, client } = await show();
    load.mockRejectedValueOnce(failure);
    const queryKey = name === 'сумма' ? queryKeys.savings : queryKeys.savingsDeposits.all;
    await act(async () => client.refetchQueries({ queryKey }));
    await wait(0);
    expect(byText(container, ERROR)).toHaveLength(1);
    expect(sees(container, own) && sees(container, other)).toBe(true);
  });
});

test('жест обновления перечитывает сумму и историю', async () => {
  const { container } = await show();
  const [scroll] = container.queryAll((node) => 'refreshControl' in node.props);
  await act(async () => scroll.props.refreshControl.props.onRefresh());
  await wait(0);
  expect(loadSavings).toHaveBeenCalledTimes(2);
  expect(loadDeposits).toHaveBeenCalledTimes(2);
});

test('возврат на экран перечитывает только устаревшее', async () => {
  await renderScreen(<SavingsScreen />);
  const loads = [loadSavings, loadDeposits];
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
  loadDeposits.mockReturnValueOnce(slow.promise);
  const { container } = await renderScreen(<SavingsScreen />);
  await wait(SLOW_AFTER_MS);
  expect(byText(container, 'Сервер запускается, это займёт до минуты')).toHaveLength(1);
  await act(async () => slow.reject(new Error('нет сети')));
  await wait(1);
  expect(byText(container, 'Сервер запускается, это займёт до минуты')).toHaveLength(0);
  // Сама область остаётся: новую диктор не объявил бы.
  expect(byRole(container, 'status')).toHaveLength(1);
  await act(async () => done());
});
