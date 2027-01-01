import { router } from 'expo-router';
import { act, useEffect as mockUseEffect } from 'react';
import type { TestInstance } from 'test-renderer';

import { getGoal, type Goal } from '@/api/goals';
import { queryKeys } from '@/api/keys';
import GoalScreen from '@/app/goals/[id]/index';
import { byRole, byText, press } from '@/test-utils/render';
import { renderScreen, wait } from '@/test-utils/screen';

jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), dismissTo: jest.fn() },
  useLocalSearchParams: () => ({ id: '7' }),
  useFocusEffect: (effect: () => void) => mockUseEffect(effect, [effect]),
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

const CLOSED: Goal = {
  id: 7,
  name: 'Велосипед',
  target_cents: 100000,
  current_cents: 0,
  status: 'archived',
  archived_amount_cents: 90000,
  // В Минске уже 14 ноября.
  archived_at: '2026-11-13T21:30:00Z',
  created_at: '2026-06-03T10:00:00Z',
  updated_at: '2026-11-13T21:30:00Z',
};
const load = jest.mocked(getGoal);
const NOTE = 'Закрытую цель нельзя изменить, пополнить или удалить.';

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  jest.mocked(router.navigate).mockClear();
  load.mockReset().mockResolvedValue(CLOSED);
});

afterEach(() => {
  jest.useRealTimers();
});

const show = async (fields: Partial<Goal> = {}) => {
  load.mockResolvedValue({ ...CLOSED, ...fields });
  return renderScreen(<GoalScreen />);
};
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const labels = (container: TestInstance) =>
  byRole(container, 'button').map((node) => node.props.accessibilityLabel);

test('итог, даты и план; из действий только история', async () => {
  const { container } = await show();
  for (const text of [
    'Велосипед',
    '900,00',
    'Потрачено. Цель закрыта 14 ноября 2026',
    'Планировали',
    '1\u00A0000,00',
    'Создана',
    '3 июня',
    NOTE,
  ]) {
    expect([text, sees(container, text)]).toEqual([text, true]);
  }
  expect(labels(container)).toEqual(['Назад', 'Пополнения']);
  await press(byRole(container, 'button')[1]);
  expect(jest.mocked(router.navigate).mock.calls).toEqual([['/goals/7/deposits']]);
});

test('без суммы и пустая: строки «Планировали» нет, потрачено 0,00', async () => {
  const { container } = await show({ target_cents: null, archived_amount_cents: 0 });
  expect(sees(container, 'Планировали')).toBe(false);
  expect(sees(container, '0,00')).toBe(true);
  expect(sees(container, 'Создана')).toBe(true);
});

test('создана в другом году: с годом', async () => {
  const { container } = await show({ created_at: '2025-06-03T10:00:00Z' });
  expect(sees(container, '3 июня 2025')).toBe(true);
});

test('закрыли при открытом экране: действия пропали', async () => {
  const { container, client } = await show({
    status: 'active',
    current_cents: 90000,
    archived_amount_cents: null,
    archived_at: null,
  });
  expect(labels(container)).toContain('Закрыть цель');
  expect(sees(container, NOTE)).toBe(false);
  await act(async () => void client.setQueryData(queryKeys.goals.detail(7), CLOSED));
  await wait(0);
  expect(labels(container)).toEqual(['Назад', 'Пополнения']);
});
