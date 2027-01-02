import { router } from 'expo-router';
import { act, useEffect as mockUseEffect } from 'react';
import type { TestInstance } from 'test-renderer';

import { getGoals, type Goal } from '@/api/goals';
import ClosedGoalsScreen from '@/app/goals/closed';
import { closedGoals } from '@/lib/goals';
import { byRole, byText, flatStyle, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

jest.mock('expo-router', () => ({
  router: { navigate: jest.fn() },
  useFocusEffect: (effect: () => void) => mockUseEffect(effect, [effect]),
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/api/goals', () => ({ getGoals: jest.fn() }));

const load = jest.mocked(getGoals);
const closed = (id: number, name: string, archived_at: string, cents: number | null = 90000) =>
  ({
    id,
    name,
    archived_at,
    archived_amount_cents: cents,
    current_cents: 0,
    target_cents: 100000,
    status: 'archived',
  }) as Goal;
const GOALS = [
  closed(1, 'Велосипед', '2026-11-14T10:00:00Z'),
  closed(2, 'Отпуск', '2025-12-05T10:00:00Z', null),
  { ...closed(3, 'Ноутбук', ''), status: 'active', archived_at: null } as Goal,
  closed(4, 'Диван', '2026-12-30T08:00:00Z'),
];
const ERROR = 'Не удалось загрузить';
const EMPTY = 'Закрытых целей пока нет';
const failure = new Error('нет сети');

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  jest.mocked(router.navigate).mockClear();
  load.mockReset().mockResolvedValue(GOALS);
});

afterEach(() => {
  jest.useRealTimers();
});

const show = () => renderScreen(<ClosedGoalsScreen />);
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const labels = (container: TestInstance) =>
  byRole(container, 'button').map((node) => node.props.accessibilityLabel);
const pull = async (container: TestInstance) => {
  const [scroll] = container.queryAll((node) => 'refreshControl' in node.props);
  await act(async () => scroll.props.refreshControl.props.onRefresh());
  await wait(0);
};

test('только закрытые, последние сверху; строка открывает цель', async () => {
  const { container } = await show();
  expect(labels(container)).toEqual([
    'Назад',
    'Диван, 900 рублей, Закрыта 30 декабря',
    'Велосипед, 900 рублей, Закрыта 14 ноября',
    'Отпуск, 0 рублей, Закрыта 5 декабря 2025',
  ]);
  expect(sees(container, '900,00') && sees(container, '0,00')).toBe(true);
  expect(sees(container, 'Закрыта 14 ноября')).toBe(true);
  expect(container.queryAll((node) => node.props.testID === 'goal-track')).toHaveLength(0);
  await press(byRole(container, 'button')[1]);
  expect(jest.mocked(router.navigate).mock.calls).toEqual([['/goals/4']]);
});

test('загрузка, ошибка, повтор', async () => {
  const slow = deferred<Goal[]>();
  load.mockReturnValueOnce(slow.promise);
  const { container } = await show();
  expect(byRole(container, 'progressbar')).toHaveLength(1);
  expect(sees(container, EMPTY)).toBe(false);
  await act(async () => slow.reject(failure));
  await wait(0);
  expect(byRole(container, 'progressbar')).toHaveLength(0);
  expect(sees(container, ERROR)).toBe(true);
  // Экран целиком цвета целей, и текст на нём свой.
  expect(flatStyle(byText(container, ERROR)[0]).color).toBe('#11293E');
  expect(sees(container, EMPTY)).toBe(false);
  await press(byRole(container, 'button').at(-1)!);
  await wait(0);
  expect(sees(container, ERROR)).toBe(false);
  expect(sees(container, 'Диван')).toBe(true);
});

test('обновление не удалось: прежний список и полоса', async () => {
  const { container } = await show();
  load.mockRejectedValueOnce(failure);
  await pull(container);
  expect(sees(container, ERROR) && sees(container, 'Диван')).toBe(true);
  await pull(container);
  expect(sees(container, ERROR)).toBe(false);
});

test('пусто: активные не в счёт', async () => {
  load.mockResolvedValue([GOALS[2]]);
  const { container } = await show();
  expect(sees(container, EMPTY)).toBe(true);
  expect(sees(container, 'Ноутбук')).toBe(false);
});

test('порядок в пределах секунды и при равном времени', () => {
  const order = closedGoals([
    closed(1, '', '2026-12-30T08:00:00Z'),
    closed(2, '', '2026-12-30T08:00:00.5Z'),
    closed(3, '', '2026-12-30T08:00:00Z'),
  ]);
  expect(order.map(({ id }) => id)).toEqual([2, 3, 1]);
});
