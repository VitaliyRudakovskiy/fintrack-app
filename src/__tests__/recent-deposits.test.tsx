import { router } from 'expo-router';
import { act, useEffect as mockUseEffect } from 'react';
import type { TestInstance } from 'test-renderer';

import { getMe } from '@/api/auth';
import { ApiError } from '@/api/client';
import type { Deposit } from '@/api/deposits';
import { getGoal, getGoalDeposits, type Goal } from '@/api/goals';
import { invalidateAfter } from '@/api/invalidate';
import { getProfiles } from '@/api/profiles';
import GoalScreen from '@/app/goals/[id]/index';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

const mockShow = jest.fn();
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), dismissTo: jest.fn() },
  useLocalSearchParams: () => ({ id: '7' }),
  useFocusEffect: (effect: () => void) => mockUseEffect(effect, [effect]),
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: mockShow }) }));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('@/api/auth', () => ({ getMe: jest.fn() }));
jest.mock('@/api/profiles', () => ({ getProfiles: jest.fn() }));
jest.mock('@/api/goals', () => ({ getGoal: jest.fn(), getGoalDeposits: jest.fn() }));

const load = jest.mocked(getGoalDeposits);
const loadGoal = jest.mocked(getGoal);
const ERROR = 'Не удалось загрузить';
const AMOUNT = '1\u00A0240,00';
const ROWS = [
  'Вы, Сегодня, 100 рублей',
  'Максим, 20 декабря, С премии, 200 рублей',
  'Вы, 5 декабря, 300 рублей',
];
const GOAL = {
  id: 7,
  name: 'Ноутбук',
  target_cents: 300000,
  current_cents: 124000,
  status: 'active',
  archived_amount_cents: null,
  archived_at: null,
  created_at: '2026-06-03T10:00:00Z',
} as Goal;
const deposit = (id: number, author_id: number, created_at: string, note = ''): Deposit => ({
  id,
  author_id,
  created_at,
  note,
  amount_cents: id * 100,
});
let server: Deposit[];

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  mockShow.mockClear();
  jest.mocked(router.navigate).mockClear();
  jest.mocked(router.dismissTo).mockClear();
  jest
    .mocked(getMe)
    .mockReset()
    .mockResolvedValue({ id: 1, name: 'Анна' } as never);
  jest
    .mocked(getProfiles)
    .mockReset()
    .mockResolvedValue([
      { id: 1, name: 'Анна', color: '#8A3B5C' },
      { id: 2, name: 'Максим', color: '#2B5F8A' },
    ]);
  loadGoal.mockReset().mockResolvedValue(GOAL);
  // Свежие первыми, как на сервере.
  server = [
    deposit(100, 1, '2026-12-30T09:00:00Z'),
    deposit(200, 2, '2026-12-20T09:00:00Z', 'С премии'),
    deposit(300, 1, '2026-12-05T09:00:00Z'),
  ];
  load
    .mockReset()
    .mockImplementation(async (_id, { limit = 50, offset = 0 } = {}) =>
      server.slice(offset, offset + limit),
    );
});

afterEach(() => {
  jest.useRealTimers();
});

const show = () => renderScreen(<GoalScreen />);
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const button = (container: TestInstance, label: string) =>
  byRole(container, 'button').find((node) => node.props.accessibilityLabel === label)!;
const rows = (container: TestInstance) =>
  byRole(container, 'button')
    .map((node) => node.props.accessibilityLabel as string)
    .filter((label) => label.endsWith('рублей') && !label.startsWith('Пополнить'));

test('две последние строки; строки и «Все» ведут к истории', async () => {
  const { container } = await show();
  expect(load.mock.calls).toEqual([[7, { limit: 2 }, expect.any(AbortSignal)]]);
  expect(rows(container)).toEqual(ROWS.slice(0, 2));
  await press(button(container, 'Все пополнения'));
  await press(button(container, ROWS[1]));
  expect(jest.mocked(router.navigate).mock.calls).toEqual([
    ['/goals/7/deposits'],
    ['/goals/7/deposits'],
  ]);
});

test('пополнений нет: блока нет, изменение цели на месте', async () => {
  server = [];
  const { container } = await show();
  expect(sees(container, 'Пополнения') || sees(container, 'Все')).toBe(false);
  expect(button(container, 'Название и сумма')).toBeDefined();
});

test.each([
  ['история', load],
  ['профиль', jest.mocked(getMe)],
  ['профили', jest.mocked(getProfiles)],
])('загрузка и ошибка блока: цель видна, повтор помогает (%s)', async (_name, request) => {
  const slow = deferred<never>();
  request.mockReset().mockReturnValueOnce(slow.promise);
  const { container } = await show();
  expect(byRole(container, 'progressbar')).toHaveLength(1);
  expect(sees(container, 'Пополнения') && sees(container, AMOUNT)).toBe(true);
  await act(async () => slow.reject(new Error('нет сети')));
  await wait(0);
  expect(byRole(container, 'progressbar')).toHaveLength(0);
  expect(byText(container, ERROR)).toHaveLength(1);
  expect(sees(container, AMOUNT)).toBe(true);
  expect(button(container, 'Название и сумма')).toBeDefined();
  expect(button(container, 'Пополнить на 50 рублей')).toBeDefined();
  const again = deferred<never>();
  request.mockReturnValueOnce(again.promise);
  await press(button(container, 'Повторить'));
  await wait(0);
  expect(request).toHaveBeenCalledTimes(2);
  expect(loadGoal).toHaveBeenCalledTimes(1);
});

test('после пополнения блок новый', async () => {
  const { container, client } = await show();
  server.unshift(deposit(500, 2, '2026-12-30T10:00:00Z'));
  await act(async () => invalidateAfter('goalDeposit', client));
  await wait(0);
  expect(rows(container)).toEqual(['Максим, Сегодня, 500 рублей', ROWS[0]]);
});

test('жест обновляет цель, пополнения и профили', async () => {
  const { container } = await show();
  const [scroll] = container.queryAll((node) => 'refreshControl' in node.props);
  await act(async () => scroll.props.refreshControl.props.onRefresh());
  await wait(0);
  expect([loadGoal, load, jest.mocked(getProfiles)].map((mock) => mock.mock.calls.length)).toEqual([
    2, 2, 2,
  ]);
});

test('закрытая цель: блока нет', async () => {
  loadGoal.mockResolvedValue({
    ...GOAL,
    status: 'archived',
    archived_amount_cents: 124000,
    archived_at: '2026-12-20T10:00:00Z',
  });
  const { container } = await show();
  expect(byRole(container, 'button').map((node) => node.props.accessibilityLabel)).toEqual([
    'Назад',
    'Пополнения',
  ]);
  expect(rows(container)).toEqual([]);
});

test('истории нет, потому что цель удалена: сообщение и уход', async () => {
  load.mockRejectedValue(new ApiError(404, 'not_found'));
  const { container } = await show();
  expect(mockShow.mock.calls).toEqual([[{ message: 'Цель удалена', tone: 'error' }]]);
  expect(jest.mocked(router.dismissTo).mock.calls).toEqual([['/savings']]);
  expect(sees(container, ERROR)).toBe(false);
});
