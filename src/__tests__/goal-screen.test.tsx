import { router } from 'expo-router';
import { act, useEffect as mockUseEffect } from 'react';
import type { TestInstance } from 'test-renderer';

import { ApiError } from '@/api/client';
import { getGoal, type Goal } from '@/api/goals';
import { queryKeys } from '@/api/keys';
import GoalScreen from '@/app/goals/[id]/index';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

const mockShow = jest.fn();
let mockId = '7';

jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), dismissTo: jest.fn() },
  useLocalSearchParams: () => ({ id: mockId }),
  useFocusEffect: (effect: () => void) => mockUseEffect(effect, [effect]),
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: mockShow }) }));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('@/api/auth', () => ({ getMe: async () => ({ id: 1 }) }));
jest.mock('@/api/profiles', () => ({ getProfiles: async () => [] }));
jest.mock('@/api/goals', () => ({ getGoal: jest.fn(), getGoalDeposits: async () => [] }));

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
const load = jest.mocked(getGoal);
const AMOUNT = '1\u00A0240,00';
const CAPTION = 'из 3\u00A0000,00\u00A0BYN, осталось 1\u00A0760,00';
const ERROR = 'Не удалось загрузить';
const failure = new Error('нет сети');
const gone = new ApiError(404, 'not_found');

beforeEach(() => {
  jest.useFakeTimers();
  mockId = '7';
  mockShow.mockClear();
  jest.mocked(router.navigate).mockClear();
  jest.mocked(router.dismissTo).mockClear();
  load.mockReset().mockResolvedValue(GOAL);
});

afterEach(() => {
  jest.useRealTimers();
});

const show = () => renderScreen(<GoalScreen />);
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const button = (container: TestInstance, label: string) =>
  byRole(container, 'button').find((node) => node.props.accessibilityLabel === label)!;
const pull = async (container: TestInstance) => {
  const [scroll] = container.queryAll((node) => 'refreshControl' in node.props);
  await act(async () => scroll.props.refreshControl.props.onRefresh());
  await wait(0);
};
const expectGone = () => {
  expect(mockShow.mock.calls).toEqual([[{ message: 'Цель удалена', tone: 'error' }]]);
  expect(jest.mocked(router.dismissTo).mock.calls).toEqual([['/savings']]);
};

test('название, сумма, подпись; строка ведёт к изменению', async () => {
  const { container } = await show();
  expect(load.mock.calls).toEqual([[7, expect.any(AbortSignal)]]);
  expect(byRole(container, 'header').map((node) => node.children.join(''))).toEqual(['Ноутбук']);
  expect(sees(container, AMOUNT) && sees(container, CAPTION)).toBe(true);
  await press(button(container, 'Название и сумма'));
  expect(jest.mocked(router.navigate).mock.calls).toEqual([['/goals/7/edit']]);
});

test('закрытая цель: итоговая сумма, без остатка и изменения', async () => {
  load.mockResolvedValue({
    ...GOAL,
    status: 'archived',
    current_cents: 0,
    archived_amount_cents: 310000,
    archived_at: '2026-12-20T10:00:00Z',
  });
  const { container } = await show();
  expect(sees(container, '3\u00A0100,00')).toBe(true);
  expect(container.queryAll((node) => node.children.join('').startsWith('из '))).toHaveLength(0);
  expect(button(container, 'Название и сумма')).toBeUndefined();
});

test('загрузка, ошибка, «Повторить»', async () => {
  const slow = deferred<Goal>();
  load.mockReturnValueOnce(slow.promise);
  const { container } = await show();
  expect(byRole(container, 'progressbar')).toHaveLength(3);
  expect(button(container, 'Название и сумма')).toBeUndefined();
  await act(async () => slow.reject(failure));
  await wait(0);
  expect(sees(container, ERROR)).toBe(true);
  expect(byRole(container, 'progressbar')).toHaveLength(0);
  expect(button(container, 'Назад')).toBeDefined();
  await press(button(container, 'Повторить'));
  await wait(0);
  expect(sees(container, ERROR)).toBe(false);
  expect(sees(container, AMOUNT)).toBe(true);
});

test('обновление не удалось: прежние данные остаются', async () => {
  const { container } = await show();
  load.mockRejectedValueOnce(failure);
  await pull(container);
  expect(sees(container, ERROR) && sees(container, AMOUNT)).toBe(true);
  await press(button(container, 'Повторить'));
  await wait(0);
  expect(sees(container, ERROR)).toBe(false);
});

describe('цели нет', () => {
  test('404: одно сообщение и один переход, список целей перечитается', async () => {
    load.mockRejectedValue(gone);
    const { container, client, rerender } = await show();
    expectGone();
    expect(sees(container, ERROR)).toBe(false);
    client.setQueryData(queryKeys.goals.list, []);
    await rerender(<GoalScreen />);
    await pull(container);
    expectGone();
    expect(load).toHaveBeenCalledTimes(2);
  });

  test('сервер снова отдал цель и снова 404: уход всё равно один', async () => {
    const { container } = await show();
    load.mockRejectedValueOnce(gone);
    await pull(container);
    expectGone();
    await pull(container);
    load.mockRejectedValueOnce(gone);
    await pull(container);
    expect(load).toHaveBeenCalledTimes(4);
    expectGone();
  });

  test('список целей помечен устаревшим', async () => {
    const { container, client } = await show();
    client.setQueryData(queryKeys.goals.list, [GOAL]);
    load.mockRejectedValue(gone);
    await pull(container);
    expectGone();
    expect(client.getQueryState(queryKeys.goals.list)?.isInvalidated).toBe(true);
    // Саму цель заново не спрашивали.
    expect(load).toHaveBeenCalledTimes(2);
  });

  test.each(['abc', '0', '-1', '1.5', '1e3', '99999999999999999999'])(
    'номер «%s»: запроса нет',
    async (id) => {
      mockId = id;
      await show();
      expect(load).not.toHaveBeenCalled();
      expectGone();
    },
  );
});
