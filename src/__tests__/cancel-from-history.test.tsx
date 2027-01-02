import { act, createElement as mockCreateElement, type ComponentProps } from 'react';
import type { ScrollView } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { ApiError } from '@/api/client';
import { renewSession } from '@/api/currentSession';
import type { Deposit } from '@/api/deposits';
import { cancelGoalDeposit, getGoal, getGoalDeposits, type Goal } from '@/api/goals';
import { invalidateAfter } from '@/api/invalidate';
import { cancelSavingsDeposit, getSavings, getSavingsDeposits } from '@/api/savings';
import GoalDepositsScreen from '@/app/goals/[id]/deposits';
import SavingsDepositsScreen from '@/app/savings/deposits';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

jest.mock('@/components/ui/RefreshScrollView', () => ({
  RefreshScrollView: ({ children }: ComponentProps<typeof ScrollView>) =>
    mockCreateElement('ScrollView', null, children),
}));
const mockShow = jest.fn();
let mockFocused = true;
jest.mock('expo-router', () => ({
  router: { dismissTo: jest.fn() },
  useLocalSearchParams: () => ({ id: '7' }),
  useFocusEffect: jest.fn(),
  useIsFocused: () => mockFocused,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/components/ui/Snackbar', () => ({
  useSnackbar: () => ({ show: mockShow }),
}));
jest.mock('@/api/useMe', () => ({
  useMe: () => ({ data: { id: 1 }, isError: false }),
}));
jest.mock('@/api/profiles', () => ({
  getProfiles: async () => [
    { id: 1, name: 'Анна', color: '#8A3B5C' },
    { id: 2, name: 'Максим', color: '#2B5F8A' },
  ],
}));
jest.mock('@/api/invalidate', () => ({
  invalidateAfter: jest.fn(async () => {}),
}));
jest.mock('@/api/goals', () => ({
  getGoal: jest.fn(),
  getGoalDeposits: jest.fn(),
  cancelGoalDeposit: jest.fn(),
}));
jest.mock('@/api/savings', () => ({
  getSavings: jest.fn(),
  getSavingsDeposits: jest.fn(),
  cancelSavingsDeposit: jest.fn(),
}));

const TITLE = 'Отменить пополнение?';
const HINT = 'Нажмите на пополнение, чтобы отменить его.';
const DONE = { tone: 'success', message: 'Пополнение отменено' };
const FAILED = 'Не удалось отменить. Попробуйте ещё раз';
const CLOSED = 'Цель уже закрыта';
const GOAL = {
  id: 7,
  name: 'Ноутбук',
  target_cents: 300000,
  current_cents: 124000,
  status: 'active',
  archived_amount_cents: null,
} as Goal;
const ARCHIVED: Goal = {
  ...GOAL,
  status: 'archived',
  current_cents: 0,
  archived_amount_cents: 124000,
};
const DEPOSITS: Deposit[] = [
  {
    id: 5,
    author_id: 1,
    amount_cents: 10000,
    note: '',
    created_at: '2026-12-30T08:00:00Z',
  },
  {
    id: 4,
    author_id: 2,
    amount_cents: 20000,
    note: '',
    created_at: '2026-12-28T10:00:00Z',
  },
];
const refusal = (code: 'conflict' | 'insufficient_funds') => new ApiError(409, code);
const offline = new Error('нет сети');

const loadGoal = jest.mocked(getGoal);
const loadSavings = jest.mocked(getSavings);
const cancelGoal = jest.mocked(cancelGoalDeposit);
const cancelSavings = jest.mocked(cancelSavingsDeposit);

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  mockFocused = true;
  mockShow.mockClear();
  jest.mocked(invalidateAfter).mockClear();
  loadGoal.mockReset().mockResolvedValue(GOAL);
  loadSavings.mockReset().mockResolvedValue({ balance_cents: 345000, updated_at: '' });
  jest.mocked(getGoalDeposits).mockReset().mockResolvedValue(DEPOSITS);
  jest.mocked(getSavingsDeposits).mockReset().mockResolvedValue(DEPOSITS);
  cancelGoal.mockReset().mockResolvedValue(undefined);
  cancelSavings.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  jest.useRealTimers();
});

const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const button = (container: TestInstance, label: string) =>
  byRole(container, 'button').find((node) =>
    String(node.props.accessibilityLabel).startsWith(label),
  );
async function tap(container: TestInstance, label: string) {
  await press(button(container, label)!);
  await wait(0);
}
const showGoal = () => renderScreen(<GoalDepositsScreen />);
const showSavings = () => renderScreen(<SavingsDepositsScreen />);

test.each([
  [
    'цель, своё',
    showGoal,
    'Вы',
    'Ноутбук, сегодня. 100,00 вернутся на ваш баланс, в цели останется 1 140,00.',
  ],
  [
    'цель, чужое',
    showGoal,
    'Максим',
    'Ноутбук, 28 декабря. 200,00 вернутся на баланс того, кто пополнял, в цели останется 1 040,00.',
  ],
  [
    'копилка, своё',
    showSavings,
    'Вы',
    'Копилка, сегодня. 100,00 вернутся на ваш баланс, в копилке останется 3 350,00.',
  ],
  [
    'копилка, чужое',
    showSavings,
    'Максим',
    'Копилка, 28 декабря. 200,00 вернутся на баланс того, кто пополнял, в копилке останется 3 250,00.',
  ],
])('текст окна: %s', async (_name, show, row, message) => {
  const { container } = await show();
  expect(sees(container, HINT)).toBe(true);
  await tap(container, row);
  expect(sees(container, TITLE)).toBe(true);
  expect(sees(container, message.replace(/(\d) (\d)/g, '$1\u00A0$2'))).toBe(true);
  await tap(container, 'Оставить');
  expect(sees(container, TITLE)).toBe(false);
  expect(cancelGoal).not.toHaveBeenCalled();
  expect(cancelSavings).not.toHaveBeenCalled();
});

test('остаток по свежим данным; если денег уже меньше, о нём молчим', async () => {
  const { container } = await showSavings();
  loadSavings.mockResolvedValue({ balance_cents: 9999, updated_at: '' });
  await tap(container, 'Вы');
  expect(sees(container, 'Копилка, сегодня. 100,00 вернутся на ваш баланс.')).toBe(true);
});

test('два нажатия на строку и на кнопку: одно чтение и один запрос', async () => {
  const { container } = await showGoal();
  const fresh = deferred<Goal>();
  loadGoal.mockClear().mockReturnValue(fresh.promise);
  await press(button(container, 'Вы')!);
  await press(button(container, 'Максим')!);
  expect(loadGoal).toHaveBeenCalledTimes(1);
  expect(sees(container, TITLE)).toBe(false);
  await act(async () => fresh.resolve(GOAL));
  await wait(0);

  const reply = deferred<void>();
  cancelGoal.mockReturnValue(reply.promise);
  const confirm = button(container, 'Отменить пополнение')!;
  await act(async () => {
    confirm.props.onClick({ nativeEvent: {} });
    confirm.props.onClick({ nativeEvent: {} });
  });
  await tap(container, 'Оставить');
  expect(sees(container, TITLE)).toBe(true);
  expect(cancelGoal.mock.calls).toEqual([[5]]);
  await act(async () => reply.resolve());
  await wait(0);
  expect(sees(container, TITLE)).toBe(false);
  expect(mockShow.mock.calls).toEqual([[DONE]]);
  expect(jest.mocked(invalidateAfter).mock.calls).toEqual([['goalDeposit']]);
});

test.each([
  [
    'копилка: уже отменено',
    showSavings,
    () => cancelSavings.mockRejectedValue(refusal('conflict')),
  ],
  ['цель: уже отменено', showGoal, () => cancelGoal.mockRejectedValue(refusal('conflict'))],
])('%s: окно закрыто, сообщение как после отмены', async (_name, show, refuse) => {
  const { container } = await show();
  await tap(container, 'Вы');
  refuse();
  await tap(container, 'Отменить пополнение');
  expect(sees(container, TITLE)).toBe(false);
  expect(mockShow.mock.calls).toEqual([[DONE]]);
  expect(invalidateAfter).toHaveBeenCalledTimes(1);
});

test('копилка: деньги потрачены: текст в окне, строка на месте', async () => {
  const { container } = await showSavings();
  await tap(container, 'Вы');
  cancelSavings.mockRejectedValue(refusal('insufficient_funds'));
  await tap(container, 'Отменить пополнение');
  expect(sees(container, TITLE)).toBe(true);
  expect(sees(container, 'Деньги из копилки уже потрачены')).toBe(true);
  expect(button(container, 'Вы')).toBeDefined();
  expect(mockShow).not.toHaveBeenCalled();
  expect(jest.mocked(invalidateAfter).mock.calls).toEqual([['savingsDeposit']]);
});

test('цель закрыли, пока окно открыто: текст в окне, строка на месте', async () => {
  const { container } = await showGoal();
  await tap(container, 'Вы');
  cancelGoal.mockRejectedValue(refusal('conflict'));
  loadGoal.mockResolvedValue(ARCHIVED);
  await tap(container, 'Отменить пополнение');
  expect(sees(container, TITLE)).toBe(true);
  expect(sees(container, CLOSED)).toBe(true);
  expect(sees(container, 'Вы')).toBe(true);
  expect(mockShow).not.toHaveBeenCalled();
});

test('не отменилось: можно повторить, ошибка на время повтора убрана', async () => {
  const { container } = await showGoal();
  await tap(container, 'Вы');
  cancelGoal.mockRejectedValueOnce(offline);
  await tap(container, 'Отменить пополнение');
  expect(sees(container, FAILED)).toBe(true);
  const reply = deferred<void>();
  cancelGoal.mockReturnValueOnce(reply.promise);
  await tap(container, 'Отменить пополнение');
  expect(sees(container, FAILED)).toBe(false);
  await act(async () => reply.resolve());
  await wait(0);
  expect(cancelGoal.mock.calls).toEqual([[5], [5]]);
  expect(sees(container, TITLE)).toBe(false);
  expect(mockShow.mock.calls).toEqual([[DONE]]);
});

test('ошибка прошлого окна не видна у другого пополнения', async () => {
  const { container } = await showGoal();
  await tap(container, 'Вы');
  cancelGoal.mockRejectedValueOnce(offline);
  await tap(container, 'Отменить пополнение');
  await tap(container, 'Оставить');
  await tap(container, 'Максим');
  expect(sees(container, TITLE)).toBe(true);
  expect(sees(container, FAILED)).toBe(false);
});

test('свежих данных нет: окна нет, сообщение об ошибке', async () => {
  const { container } = await showSavings();
  loadSavings.mockRejectedValueOnce(offline);
  await tap(container, 'Вы');
  expect(sees(container, TITLE)).toBe(false);
  expect(mockShow.mock.calls).toEqual([[{ tone: 'error', message: 'Не удалось загрузить' }]]);
  await tap(container, 'Вы');
  expect(sees(container, TITLE)).toBe(true);
});

test('пока читали, ушли с экрана: окна нет', async () => {
  const { container, rerender } = await showSavings();
  const fresh = deferred<{ balance_cents: number; updated_at: string }>();
  loadSavings.mockReturnValue(fresh.promise);
  await press(button(container, 'Вы')!);
  mockFocused = false;
  await rerender(<SavingsDepositsScreen />);
  await act(async () => fresh.resolve({ balance_cents: 1, updated_at: '' }));
  await wait(0);
  expect(sees(container, TITLE)).toBe(false);
});

test('по свежим данным цель закрыта: окна нет, строки больше не нажимаются', async () => {
  const { container } = await showGoal();
  loadGoal.mockResolvedValue(ARCHIVED);
  await tap(container, 'Вы');
  expect(sees(container, TITLE)).toBe(false);
  expect(mockShow.mock.calls).toEqual([[{ tone: 'error', message: CLOSED }]]);
  expect(button(container, 'Вы')).toBeUndefined();
});

test('у закрытой цели нет нажатия и подсказки', async () => {
  loadGoal.mockResolvedValue(ARCHIVED);
  const { container } = await showGoal();
  expect(sees(container, 'Вы')).toBe(true);
  expect(button(container, 'Вы')).toBeUndefined();
  expect(sees(container, HINT)).toBe(false);
});

test('подсказки нет у пустого списка и пока есть следующая страница', async () => {
  jest.mocked(getSavingsDeposits).mockResolvedValue([]);
  const empty = await showSavings();
  expect(sees(empty.container, 'Пополнений пока нет')).toBe(true);
  expect(sees(empty.container, HINT)).toBe(false);

  const page = Array.from({ length: 100 }, (_, index) => ({
    ...DEPOSITS[0],
    id: 200 - index,
  }));
  jest.mocked(getSavingsDeposits).mockResolvedValue(page);
  const long = await showSavings();
  expect(sees(long.container, 'Вы')).toBe(true);
  expect(sees(long.container, HINT)).toBe(false);
});

test.each([
  ['отменено', async () => {}],
  ['не отменилось', async () => Promise.reject(offline)],
])('сеанс сменился, пока отменяли (%s): тихо, повторно не уходит', async (_name, answer) => {
  const { container } = await showGoal();
  await tap(container, 'Вы');
  const reply = deferred<void>();
  cancelGoal.mockReturnValue(reply.promise.then(answer));
  await tap(container, 'Отменить пополнение');
  renewSession();
  await act(async () => reply.resolve());
  await wait(0);
  expect(mockShow).not.toHaveBeenCalled();
  expect(invalidateAfter).not.toHaveBeenCalled();
  expect(sees(container, FAILED)).toBe(false);
  await tap(container, 'Отменить пополнение');
  expect(cancelGoal).toHaveBeenCalledTimes(1);
});

test('401: ни ошибки, ни обновления: дальше решает вход', async () => {
  const { container } = await showGoal();
  await tap(container, 'Вы');
  cancelGoal.mockRejectedValue(new ApiError(401, 'unauthorized'));
  await tap(container, 'Отменить пополнение');
  expect(sees(container, FAILED)).toBe(false);
  expect(mockShow).not.toHaveBeenCalled();
  expect(invalidateAfter).not.toHaveBeenCalled();
});
