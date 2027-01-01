import { router } from 'expo-router';
import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { getMe, type Profile } from '@/api/auth';
import { getGoals, type Goal } from '@/api/goals';
import { queryKeys } from '@/api/keys';
import { STALE_TIME_MS } from '@/api/queryClient';
import { getSavings } from '@/api/savings';
import { SLOW_AFTER_MS, trackRequest } from '@/api/slowRequests';
import { getTransactions } from '@/api/transactions';
import HomeScreen from '@/app/(tabs)/index';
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
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('@/api/auth', () => ({ getMe: jest.fn() }));
jest.mock('@/api/savings', () => ({ getSavings: jest.fn() }));
jest.mock('@/api/goals', () => ({ getGoals: jest.fn() }));
jest.mock('@/api/transactions', () => ({ getTransactions: jest.fn() }));
jest.mock('@/api/categories', () => ({ getCategories: async () => [] }));
jest.mock('@/api/profiles', () => ({ getProfiles: async () => [] }));

const ME = {
  id: 1,
  name: 'Анна',
  color: '#8A3B5C',
  balance_cents: 128450,
  salary_dates: [5, 20],
} as Profile;
const SAVINGS = { balance_cents: 345000, updated_at: '' };
const GOALS = [
  { id: 1, status: 'active', current_cents: 230000 },
  { id: 2, status: 'active', current_cents: 178000 },
  { id: 3, status: 'archived', current_cents: 0 },
] as Goal[];

const loadMe = jest.mocked(getMe);
const loadSavings = jest.mocked(getSavings);
const loadGoals = jest.mocked(getGoals);
const loadOperations = jest.mocked(getTransactions);
const navigate = jest.mocked(router.navigate);

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  navigate.mockClear();
  loadMe.mockReset().mockResolvedValue(ME);
  loadSavings.mockReset().mockResolvedValue(SAVINGS);
  loadGoals.mockReset().mockResolvedValue(GOALS);
  loadOperations.mockReset().mockResolvedValue([]);
});

afterEach(() => {
  jest.useRealTimers();
});

const BALANCE = '1\u00A0284,50';
const COINS = '3\u00A0450,00';
const TARGETS = '4\u00A0080,00';

const button = (container: TestInstance, label: string) =>
  byRole(container, 'button').find((node) => node.props.accessibilityLabel === label)!;
/** Сумма рисуется дважды: видимая и измеритель. */
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const failure = new Error('нет сети');

test('дата по Минску, подписи и суммы', async () => {
  const { container } = await renderScreen(<HomeScreen />);
  for (const text of [
    'Среда, 30 декабря',
    'Мой баланс, BYN',
    BALANCE,
    'Зарплата через 6 дней, 5 января',
    'Общая копилка',
    COINS,
    '2 цели',
    TARGETS,
  ]) {
    expect([text, sees(container, text)]).toEqual([text, true]);
  }
  expect(byRole(container, 'progressbar')).toHaveLength(0);
});

test.each([
  ['Профиль', '/profile'],
  ['Пополнить', '/deposit'],
  ['Общая копилка, 3450 рублей', '/savings'],
  ['2 цели, 4080 рублей', '/savings'],
])('«%s» ведёт только на %s', async (label, path) => {
  const { container } = await renderScreen(<HomeScreen />);
  const target = button(container, label);
  expect(byRole(target, 'button').filter((node) => node !== target)).toHaveLength(0);
  await press(target);
  expect(navigate.mock.calls).toEqual([[path]]);
});

test('отрицательный баланс со знаком', async () => {
  loadMe.mockResolvedValue({ ...ME, balance_cents: -12040 });
  const { container } = await renderScreen(<HomeScreen />);
  expect(sees(container, '−120,40')).toBe(true);
  expect(sees(container, 'Вы в минусе. Зарплата через 6 дней')).toBe(true);
});

test('дней зарплаты нет: строки под суммой нет', async () => {
  loadMe.mockResolvedValue({ ...ME, salary_dates: [] });
  const { container } = await renderScreen(<HomeScreen />);
  expect(sees(container, BALANCE)).toBe(true);
  expect(container.queryAll((node) => /Зарплата/.test(node.children.join('')))).toHaveLength(0);
});

test('без активных целей суммы нет, слой ведёт в «Накопления»', async () => {
  loadGoals.mockResolvedValue([GOALS[2]]);
  const { container } = await renderScreen(<HomeScreen />);
  expect(sees(container, '0,00')).toBe(false);
  await press(button(container, 'Целей пока нет'));
  expect(navigate.mock.calls).toEqual([['/savings']]);
});

test('загрузка: каждый слой ждёт своего ответа', async () => {
  const slow = deferred<Goal[]>();
  loadGoals.mockReturnValue(slow.promise);
  const { container } = await renderScreen(<HomeScreen />);
  expect(sees(container, BALANCE) && sees(container, COINS)).toBe(true);
  expect(byRole(container, 'progressbar').length).toBeGreaterThan(0);
  await act(async () => slow.resolve(GOALS));
  await wait(0);
  expect(sees(container, TARGETS)).toBe(true);
  expect(byRole(container, 'progressbar')).toHaveLength(0);
});

test('пока профиля нет, аватара нет, после ошибки в профиль попасть можно', async () => {
  const slow = deferred<Profile>();
  loadMe.mockReturnValue(slow.promise);
  const { container } = await renderScreen(<HomeScreen />);
  expect(button(container, 'Профиль')).toBeUndefined();
  await act(async () => slow.reject(failure));
  await wait(0);
  await press(button(container, 'Профиль'));
  expect(navigate.mock.calls).toEqual([['/profile']]);
});

describe.each([
  ['баланс', loadMe, ME, BALANCE],
  ['копилка', loadSavings, SAVINGS, COINS],
  ['цели', loadGoals, GOALS, TARGETS],
] as const)('%s не загрузился', (_name, load, data, amount) => {
  const others = [BALANCE, COINS, TARGETS].filter((text) => text !== amount);
  const loading = load as jest.Mock;

  test('остальные слои на месте, «Повторить» загружает', async () => {
    loading.mockRejectedValueOnce(failure);
    const { container } = await renderScreen(<HomeScreen />);
    expect(others.every((text) => sees(container, text))).toBe(true);
    expect(sees(container, amount)).toBe(false);
    expect(byRole(container, 'alert')).toHaveLength(1);
    expect(byRole(container, 'progressbar')).toHaveLength(0);

    const slow = deferred<unknown>();
    loading.mockReturnValueOnce(slow.promise);
    await press(button(container, 'Повторить'));
    // Полоса остаётся на месте и показывает ход повтора.
    expect(button(container, 'Повторить').props.accessibilityState).toMatchObject({ busy: true });
    await act(async () => slow.resolve(data));
    await wait(0);
    expect(sees(container, amount)).toBe(true);
    expect(byRole(container, 'alert')).toHaveLength(0);
  });

  test('при неудачном обновлении прежняя сумма остаётся', async () => {
    const { container, client } = await renderScreen(<HomeScreen />);
    loading.mockRejectedValueOnce(failure);
    const keys = { баланс: queryKeys.me, копилка: queryKeys.savings, цели: queryKeys.goals.all };
    await act(async () => client.refetchQueries({ queryKey: keys[_name] }));
    await wait(0);
    expect(byRole(container, 'alert')).toHaveLength(1);
    expect([BALANCE, COINS, TARGETS].every((text) => sees(container, text))).toBe(true);
    await press(button(container, 'Повторить'));
    await wait(0);
    expect(byRole(container, 'alert')).toHaveLength(0);
  });
});

test('жест обновления перечитывает балансы и операции, скелетов нет', async () => {
  const { container } = await renderScreen(<HomeScreen />);
  const [scroll] = container.queryAll((node) => 'refreshControl' in node.props);
  await act(async () => scroll.props.refreshControl.props.onRefresh());
  await wait(0);
  for (const load of [loadMe, loadSavings, loadGoals, loadOperations]) {
    expect(load).toHaveBeenCalledTimes(2);
  }
  expect(byRole(container, 'progressbar')).toHaveLength(0);
});

test('возврат на экран перечитывает только устаревшее', async () => {
  await renderScreen(<HomeScreen />);
  const loads = [loadMe, loadSavings, loadGoals, loadOperations];
  await wait(STALE_TIME_MS - 1000);
  await returnToScreen();
  for (const request of loads) expect(request).toHaveBeenCalledTimes(1);
  await wait(1000);
  await returnToScreen();
  for (const request of loads) expect(request).toHaveBeenCalledTimes(2);
});

test.each([
  ['баланс', loadMe],
  ['копилка', loadSavings],
  ['цели', loadGoals],
  ['операции', loadOperations],
])('%s: первый ответ задерживается, одно сообщение до конца загрузки', async (_name, load) => {
  const done = trackRequest();
  const slow = deferred<never>();
  (load as jest.Mock).mockReturnValueOnce(slow.promise);
  const { container } = await renderScreen(<HomeScreen />);
  await wait(SLOW_AFTER_MS);
  expect(byText(container, 'Сервер запускается, это займёт до минуты')).toHaveLength(1);
  await act(async () => slow.reject(new Error('нет сети')));
  await wait(1);
  expect(byText(container, 'Сервер запускается, это займёт до минуты')).toHaveLength(0);
  // Сама область остаётся: новую диктор не объявил бы.
  expect(byRole(container, 'status')).toHaveLength(1);
  await act(async () => done());
});
