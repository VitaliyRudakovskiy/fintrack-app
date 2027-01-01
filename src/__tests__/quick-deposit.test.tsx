import { router } from 'expo-router';
import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { getGoal, type Goal } from '@/api/goals';
import GoalScreen from '@/app/goals/[id]/index';
import { returnToScreen, useFocusEffectMock as mockFocusEffect } from '@/test-utils/focus';
import { byRole, byText, press } from '@/test-utils/render';
import { renderScreen } from '@/test-utils/screen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), dismissTo: jest.fn() },
  useLocalSearchParams: () => ({ id: '7' }),
  useFocusEffect: (effect: () => void) => mockFocusEffect(effect),
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: jest.fn() }) }));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('@/api/auth', () => ({ getMe: async () => ({ id: 1 }) }));
jest.mock('@/api/profiles', () => ({ getProfiles: async () => [] }));
jest.mock('@/api/goals', () => ({ getGoal: jest.fn(), getGoalDeposits: async () => [] }));

const GOAL = { id: 7, name: 'Ноутбук', target_cents: null, current_cents: 0, status: 'active' };
const load = jest.mocked(getGoal);
const push = jest.mocked(router.push);
const TITLE = 'Пополнить с моего баланса';
const LABELS = [
  'Пополнить на 50 рублей',
  'Пополнить на 100 рублей',
  'Пополнить на 200 рублей',
  'Другая сумма',
];

beforeEach(() => {
  jest.useFakeTimers();
  push.mockClear();
  load.mockReset().mockResolvedValue(GOAL as Goal);
});

afterEach(() => {
  jest.useRealTimers();
});

const button = (container: TestInstance, label: string) =>
  byRole(container, 'button').find((node) => node.props.accessibilityLabel === label)!;

test('у каждой кнопки своя сумма в копейках, два нажатия открывают одну форму', async () => {
  const { container } = await renderScreen(<GoalScreen />);
  for (const label of LABELS) {
    await act(async () => {
      button(container, label).props.onClick({ nativeEvent: {} });
      button(container, label).props.onClick({ nativeEvent: {} });
    });
    await press(button(container, LABELS[0]));
    await returnToScreen();
  }
  expect(push.mock.calls).toEqual([
    ['/deposit?goalId=7&amount=5000'],
    ['/deposit?goalId=7&amount=10000'],
    ['/deposit?goalId=7&amount=20000'],
    ['/deposit?goalId=7'],
  ]);
});

test('закрытая цель и загрузка: быстрых сумм нет', async () => {
  load.mockResolvedValueOnce({
    ...GOAL,
    status: 'archived',
    archived_at: '2026-12-20T10:00:00Z',
    created_at: '2026-06-03T10:00:00Z',
  } as Goal);
  const closed = await renderScreen(<GoalScreen />);
  expect(byText(closed.container, TITLE)).toHaveLength(0);
  load.mockReturnValueOnce(new Promise(() => {}));
  const loading = await renderScreen(<GoalScreen />);
  expect(byText(loading.container, TITLE)).toHaveLength(0);
});
