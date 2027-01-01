import { router } from 'expo-router';
import { act, createElement as mockCreateElement, type ComponentProps } from 'react';
import type { ScrollView } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { getMe } from '@/api/auth';
import { ApiError } from '@/api/client';
import type { Deposit } from '@/api/deposits';
import { getGoal, getGoalDeposits, type Goal } from '@/api/goals';
import { getProfiles } from '@/api/profiles';
import GoalDepositsScreen from '@/app/goals/[id]/deposits';
import { useFocusEffectMock as mockFocusEffect } from '@/test-utils/focus';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

type ScrollProps = ComponentProps<typeof ScrollView> & { onRefresh: () => Promise<void> };
let mockScroll: ScrollProps;
jest.mock('@/components/ui/RefreshScrollView', () => ({
  RefreshScrollView: (props: ScrollProps) => {
    mockScroll = props;
    return mockCreateElement('ScrollView', null, props.children);
  },
}));
let mockId = '7';
const mockShow = jest.fn();
jest.mock('expo-router', () => ({
  router: { dismissTo: jest.fn() },
  useLocalSearchParams: () => ({ id: mockId }),
  useFocusEffect: (effect: () => void) => mockFocusEffect(effect),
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
const failure = new Error('нет сети');
const gone = new ApiError(404, 'not_found');
const PROFILES = [
  { id: 1, name: 'Анна', color: '#8A3B5C' },
  { id: 2, name: 'Максим', color: '#2B5F8A' },
];
const GOAL = {
  id: 7,
  name: 'Ноутбук',
  target_cents: 300000,
  current_cents: 124000,
  status: 'active',
  archived_amount_cents: null,
} as Goal;
const deposit = (id: number, author_id: number): Deposit => ({
  id,
  author_id,
  amount_cents: 10000,
  note: '',
  created_at: '2026-12-28T10:00:00Z',
});

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  mockId = '7';
  mockShow.mockClear();
  jest.mocked(router.dismissTo).mockClear();
  jest.mocked(getMe).mockResolvedValue({ id: 1, name: 'Анна', color: '#8A3B5C' } as never);
  jest.mocked(getProfiles).mockResolvedValue(PROFILES);
  loadGoal.mockReset().mockResolvedValue(GOAL);
  load.mockReset().mockResolvedValue([deposit(2, 1), deposit(1, 2)]);
});

afterEach(() => {
  jest.useRealTimers();
});

const show = () => renderScreen(<GoalDepositsScreen />);
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const labels = (container: TestInstance) =>
  byRole(container, 'button').map((node) => node.props.accessibilityLabel);
const pull = async () => {
  await act(async () => void mockScroll.onRefresh());
  await wait(0);
};
const expectGone = () => {
  expect(mockShow.mock.calls).toEqual([[{ message: 'Цель удалена', tone: 'error' }]]);
  expect(jest.mocked(router.dismissTo).mock.calls).toEqual([['/savings']]);
};

test.each<[string, Partial<Goal>, string, string[]]>([
  [
    'активная',
    {},
    'Накоплено 1\u00A0240,00',
    ['Вы, 28 декабря, 100 рублей', 'Максим, 28 декабря, 100 рублей'],
  ],
  [
    'закрытая',
    { status: 'archived', current_cents: 0, archived_amount_cents: 310000 },
    'Потрачено 3\u00A0100,00',
    [],
  ],
])('%s: название, сумма, пополнения этой цели, нажимаются только у активной', async (...args) => {
  const [, fields, caption, rows] = args;
  loadGoal.mockResolvedValue({ ...GOAL, ...fields });
  const { container } = await show();
  for (const text of ['Пополнения', 'Ноутбук', caption, 'Вы', 'Максим', '28 декабря']) {
    expect([text, sees(container, text)]).toEqual([text, true]);
  }
  expect(labels(container)).toEqual(['Назад', ...rows]);
  expect(load.mock.calls).toEqual([[7, { limit: 100, offset: 0 }, expect.any(AbortSignal)]]);
});

test('загрузка и ошибка цели, повтор', async () => {
  const slow = deferred<Goal>();
  loadGoal.mockReturnValueOnce(slow.promise);
  const { container } = await show();
  // Название, сумма и строки.
  expect(byRole(container, 'progressbar')).toHaveLength(3);
  await act(async () => slow.reject(failure));
  await wait(0);
  expect(byRole(container, 'progressbar')).toHaveLength(0);
  expect(byText(container, ERROR)).toHaveLength(1);
  expect(mockShow).not.toHaveBeenCalled();
  await press(
    byRole(container, 'button').find((node) => node.props.accessibilityLabel === 'Повторить')!,
  );
  await wait(0);
  expect(sees(container, ERROR)).toBe(false);
  expect(sees(container, 'Ноутбук') && sees(container, 'Вы')).toBe(true);
  expect(load).toHaveBeenCalledTimes(1);
});

test('пусто', async () => {
  load.mockResolvedValue([]);
  const { container } = await show();
  expect(sees(container, 'Пополнений пока нет') && sees(container, 'Ноутбук')).toBe(true);
});

describe('цели нет', () => {
  test.each([
    ['цели', () => loadGoal.mockRejectedValue(gone)],
    ['истории', () => load.mockRejectedValue(gone)],
  ])('404 у %s: одно сообщение, один переход, ошибки загрузки нет', async (_name, refuse) => {
    refuse();
    const { container } = await show();
    expectGone();
    expect(sees(container, ERROR)).toBe(false);
  });

  test('удалили при открытом экране', async () => {
    const { container } = await show();
    loadGoal.mockRejectedValue(gone);
    load.mockRejectedValue(gone);
    await pull();
    expectGone();
    expect(sees(container, ERROR)).toBe(false);
  });

  test.each(['abc', '0', '1e3'])('неверный номер %s: запросов нет', async (id) => {
    mockId = id;
    await show();
    expectGone();
    expect(load).not.toHaveBeenCalled();
    expect(loadGoal).not.toHaveBeenCalled();
  });
});
