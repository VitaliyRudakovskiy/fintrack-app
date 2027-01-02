import { router } from 'expo-router';
import { act, useEffect as mockUseEffect } from 'react';
import type { TestInstance } from 'test-renderer';

import { ApiError, NoResponseError } from '@/api/client';
import { renewSession } from '@/api/currentSession';
import { deleteGoal, getGoal, type Goal } from '@/api/goals';
import { invalidateAfter } from '@/api/invalidate';
import { queryKeys } from '@/api/keys';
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
jest.mock('@/api/auth', () => ({ getMe: async () => ({ id: 1 }) }));
jest.mock('@/api/profiles', () => ({ getProfiles: async () => [] }));
jest.mock('@/api/invalidate', () => ({ invalidateAfter: jest.fn(async () => {}) }));
jest.mock('@/api/goals', () => ({
  getGoal: jest.fn(),
  deleteGoal: jest.fn(),
  getGoalDeposits: async () => [],
}));

const load = jest.mocked(getGoal);
const remove = jest.mocked(deleteGoal);
const leave = jest.mocked(router.dismissTo);
const GOAL = {
  id: 7,
  name: 'Велопоход',
  target_cents: 120000,
  current_cents: 0,
  status: 'active',
  archived_amount_cents: null,
  archived_at: null,
  created_at: '2026-06-03T10:00:00Z',
} as Goal;
const FILLED: Goal = { ...GOAL, current_cents: 100 };
const ARCHIVED: Goal = {
  ...GOAL,
  status: 'archived',
  archived_amount_cents: 0,
  archived_at: '2026-12-30T09:00:00Z',
};
const ROW = 'Удалить цель';
const TITLE = 'Удалить цель «Велопоход»?';
const NOTE = 'Удалить можно только цель, которую ни разу не пополняли.';
const REFUSED = 'Удалить нельзя: у цели есть история пополнений. Её можно закрыть';
const FAILED = 'Не удалось удалить цель. Попробуйте ещё раз';
const gone = new ApiError(404, 'not_found');

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  mockShow.mockClear();
  leave.mockClear();
  jest.mocked(invalidateAfter).mockClear();
  load.mockReset().mockResolvedValue(GOAL);
  remove.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  jest.useRealTimers();
});

const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const buttons = (container: TestInstance, label: string) =>
  byRole(container, 'button').filter((node) => node.props.accessibilityLabel === label);
async function tap(container: TestInstance, label: string) {
  await press(buttons(container, label).at(-1)!);
  await wait(0);
}
const show = () => renderScreen(<GoalScreen />);
async function ask() {
  const screen = await show();
  await tap(screen.container, ROW);
  return screen;
}
/** Ушли один раз и молча, цель больше не спрашивают. */
async function expectDeleted(client: Awaited<ReturnType<typeof show>>['client']) {
  const requests = load.mock.calls.length;
  await act(async () => void client.refetchQueries());
  await wait(60_000);
  expect(load).toHaveBeenCalledTimes(requests);
  expect(leave.mock.calls).toEqual([['/savings']]);
  expect(mockShow).not.toHaveBeenCalled();
  expect(jest.mocked(invalidateAfter).mock.calls).toEqual([['goal']]);
  expect(client.getQueryData(queryKeys.goals.detail(7))).toBeUndefined();
}

test.each([
  ['с деньгами', FILLED],
  ['закрытая', ARCHIVED],
])('%s: строки и пояснения нет', async (_name, goal) => {
  load.mockResolvedValue(goal);
  const { container } = await show();
  expect(sees(container, 'Велопоход')).toBe(true);
  expect(buttons(container, ROW)).toHaveLength(0);
  expect(sees(container, NOTE)).toBe(false);
});

test('пустая: окно, «Оставить» ничего не отправляет', async () => {
  const { container } = await show();
  expect(sees(container, NOTE)).toBe(true);
  await tap(container, ROW);
  expect(sees(container, TITLE)).toBe(true);
  expect(sees(container, 'Денег в ней нет. Восстановить цель нельзя.')).toBe(true);
  await tap(container, 'Оставить');
  expect(sees(container, TITLE)).toBe(false);
  expect(remove).not.toHaveBeenCalled();
});

test.each([
  ['удалена', async () => {}],
  ['её уже нет', async () => Promise.reject(gone)],
])('%s: к накоплениям, без сообщения и запросов о ней', async (_name, answer) => {
  const { container, client } = await ask();
  remove.mockImplementation(answer);
  load.mockRejectedValue(gone);
  await tap(container, ROW);
  expect(remove.mock.calls).toEqual([[7]]);
  await expectDeleted(client);
});

test('удалил второй человек до окна: то же, что после удаления', async () => {
  const { container, client } = await show();
  load.mockRejectedValue(gone);
  await tap(container, ROW);
  expect(sees(container, TITLE)).toBe(false);
  expect(remove).not.toHaveBeenCalled();
  await expectDeleted(client);
});

test.each([
  ['пополнили', FILLED],
  ['закрыли', ARCHIVED],
])('%s до окна: окна нет, строка пропала', async (_name, goal) => {
  const { container } = await show();
  load.mockResolvedValue(goal);
  await tap(container, ROW);
  expect(sees(container, TITLE)).toBe(false);
  expect(buttons(container, ROW)).toHaveLength(0);
});

test('два нажатия: один запрос; во время отправки окно не закрыть', async () => {
  const { container } = await ask();
  const reply = deferred<void>();
  remove.mockReturnValue(reply.promise);
  const button = buttons(container, ROW).at(-1)!;
  await act(async () => {
    button.props.onClick({ nativeEvent: {} });
    button.props.onClick({ nativeEvent: {} });
  });
  await tap(container, 'Оставить');
  expect(sees(container, TITLE)).toBe(true);
  await act(async () => reply.resolve());
  await wait(0);
  expect(remove).toHaveBeenCalledTimes(1);
  expect(leave).toHaveBeenCalledTimes(1);
});

test.each([
  ['есть история', new ApiError(409, 'conflict'), REFUSED],
  ['нет ответа', new NoResponseError('network', null), FAILED],
  ['ошибка сервера', new ApiError(500, 'internal_error'), FAILED],
])('%s: текст в окне, можно повторить', async (_name, error, message) => {
  const { container } = await ask();
  remove.mockRejectedValueOnce(error);
  await tap(container, ROW);
  expect(sees(container, TITLE) && sees(container, message)).toBe(true);
  expect(leave).not.toHaveBeenCalled();
  const reply = deferred<void>();
  remove.mockReturnValueOnce(reply.promise);
  await tap(container, ROW);
  expect(sees(container, message)).toBe(false);
  await act(async () => reply.resolve());
  await wait(0);
  expect(leave).toHaveBeenCalledTimes(1);
});

test('«Закрыть» и «Удалить» подряд: одно чтение и одно окно', async () => {
  const { container } = await show();
  const fresh = deferred<Goal>();
  load.mockClear().mockReturnValue(fresh.promise);
  await press(buttons(container, 'Закрыть цель')[0]);
  await press(buttons(container, ROW)[0]);
  await act(async () => fresh.resolve(GOAL));
  await wait(0);
  expect(load).toHaveBeenCalledTimes(1);
  expect(sees(container, 'Закрыть цель «Велопоход»?')).toBe(true);
  expect(sees(container, TITLE)).toBe(false);
  expect(mockShow).not.toHaveBeenCalled();
});

test('409: цель на экране устарела, данные обновляются', async () => {
  const { container } = await ask();
  remove.mockRejectedValue(new ApiError(409, 'conflict'));
  await tap(container, ROW);
  expect(jest.mocked(invalidateAfter).mock.calls).toEqual([['goal']]);
});

test.each([
  ['удалена', async () => {}],
  ['отказ', async () => Promise.reject(new ApiError(409, 'conflict'))],
])('сеанс сменился, пока удаляли (%s): ни перехода, ни обновления', async (_name, answer) => {
  const { container } = await ask();
  const reply = deferred<void>();
  remove.mockReturnValue(reply.promise.then(answer));
  await tap(container, ROW);
  renewSession();
  await act(async () => reply.resolve());
  await wait(0);
  expect(leave).not.toHaveBeenCalled();
  expect(invalidateAfter).not.toHaveBeenCalled();
  expect(sees(container, REFUSED)).toBe(false);
  await tap(container, ROW);
  expect(remove).toHaveBeenCalledTimes(1);
});

test('401: ни ошибки, ни перехода: дальше решает вход', async () => {
  const { container } = await ask();
  remove.mockRejectedValue(new ApiError(401, 'unauthorized'));
  await tap(container, ROW);
  expect(sees(container, FAILED)).toBe(false);
  expect(leave).not.toHaveBeenCalled();
  expect(invalidateAfter).not.toHaveBeenCalled();
});
