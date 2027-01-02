import { act, useEffect as mockUseEffect } from 'react';
import type { TestInstance } from 'test-renderer';

import { ApiError, NoResponseError } from '@/api/client';
import { renewSession } from '@/api/currentSession';
import { archiveGoal, getGoal, type Goal } from '@/api/goals';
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
  archiveGoal: jest.fn(),
  getGoalDeposits: async () => [],
}));

const load = jest.mocked(getGoal);
const archive = jest.mocked(archiveGoal);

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
const MORE: Goal = { ...GOAL, current_cents: 150000 };
const ARCHIVED: Goal = {
  ...GOAL,
  status: 'archived',
  current_cents: 0,
  archived_amount_cents: 124000,
  archived_at: '2026-12-30T09:00:00Z',
};
const TITLE = 'Закрыть цель «Ноутбук»?';
const text = (sum: string) =>
  `${sum} спишутся как потраченные. В отчёт сумма не попадёт.\n\nНе записывайте покупку ещё и расходом: деньги спишутся дважды. Открыть цель снова нельзя.`;
const SUM = '1\u00A0240,00';
const NEW_SUM = '1\u00A0500,00';
const NO_ANSWER = 'Нет ответа. Проверьте цель, прежде чем повторять';
const FAILED = 'Не удалось закрыть цель. Попробуйте ещё раз';
const CHANGED = 'Сумма изменилась. Проверьте её и подтвердите ещё раз';
const ALREADY = { tone: 'error', message: 'Цель уже закрыта' };
const changed = new ApiError(409, 'goal_changed');
const conflict = new ApiError(409, 'conflict');
const lost = new NoResponseError('network', null);

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  mockShow.mockClear();
  jest.mocked(invalidateAfter).mockClear();
  load.mockReset().mockResolvedValue(GOAL);
  archive.mockReset().mockResolvedValue(ARCHIVED);
});

afterEach(() => {
  jest.useRealTimers();
});

const sees = (container: TestInstance, what: string) => byText(container, what).length > 0;
const buttons = (container: TestInstance, label: string) =>
  byRole(container, 'button').filter((node) => node.props.accessibilityLabel === label);
async function tap(container: TestInstance, label: string) {
  await press(buttons(container, label).at(-1)!);
  await wait(0);
}

/** Экран с открытым окном. */
async function ask() {
  const screen = await renderScreen(<GoalScreen />);
  await tap(screen.container, 'Закрыть цель');
  return screen;
}
/** Кнопка в окне: строка экрана называется так же. */
const confirm = (container: TestInstance) => tap(container, 'Закрыть цель');

test('перед окном цель перечитана; «Оставить открытой» ничего не отправляет', async () => {
  const { container } = await renderScreen(<GoalScreen />);
  load.mockResolvedValue(MORE);
  await tap(container, 'Закрыть цель');
  expect(sees(container, TITLE)).toBe(true);
  expect(sees(container, text(NEW_SUM))).toBe(true);
  await tap(container, 'Оставить открытой');
  expect(sees(container, TITLE)).toBe(false);
  expect(archive).not.toHaveBeenCalled();
});

test('успех: отправлена показанная сумма, экран остаётся, цели обновлены', async () => {
  const { container, client } = await ask();
  await confirm(container);
  expect(archive.mock.calls).toEqual([[7, 124000]]);
  expect(sees(container, TITLE)).toBe(false);
  expect(client.getQueryData(queryKeys.goals.detail(7))).toEqual(ARCHIVED);
  expect(jest.mocked(invalidateAfter).mock.calls).toEqual([['goalArchive']]);
  expect(mockShow).not.toHaveBeenCalled();
  expect(buttons(container, 'Закрыть цель')).toHaveLength(0);
});

test('пополнили при открытом окне: цель не закрыта, новая сумма ждёт нового нажатия', async () => {
  const { container, client } = await ask();
  archive.mockRejectedValueOnce(changed);
  load.mockResolvedValue(MORE);
  await confirm(container);
  expect(sees(container, text(NEW_SUM))).toBe(true);
  expect(sees(container, text(SUM))).toBe(false);
  expect(sees(container, CHANGED)).toBe(true);
  expect(client.getQueryData(queryKeys.goals.detail(7))).toEqual(MORE);
  await wait(60_000);
  expect(archive).toHaveBeenCalledTimes(1);
  await confirm(container);
  expect(archive.mock.calls).toEqual([
    [7, 124000],
    [7, 150000],
  ]);
  expect(sees(container, TITLE)).toBe(false);
});

test('фон обновил сумму при открытом окне: уходит та, что в окне', async () => {
  const { container, client } = await ask();
  await act(async () => client.setQueryData(queryKeys.goals.detail(7), MORE));
  await wait(0);
  expect(sees(container, text(SUM))).toBe(true);
  await confirm(container);
  expect(archive.mock.calls).toEqual([[7, 124000]]);
});

test('сумма изменилась, но не прочиталась: окно с ошибкой', async () => {
  const { container } = await ask();
  archive.mockRejectedValueOnce(changed);
  load.mockRejectedValue(lost);
  await confirm(container);
  expect(sees(container, TITLE) && sees(container, FAILED)).toBe(true);
});

test('два нажатия: один запрос; во время отправки окно не закрыть', async () => {
  const { container } = await ask();
  const reply = deferred<Goal>();
  archive.mockReturnValue(reply.promise);
  const button = buttons(container, 'Закрыть цель').at(-1)!;
  await act(async () => {
    button.props.onClick({ nativeEvent: {} });
    button.props.onClick({ nativeEvent: {} });
  });
  await tap(container, 'Оставить открытой');
  expect(sees(container, TITLE)).toBe(true);
  await act(async () => reply.resolve(ARCHIVED));
  await wait(0);
  expect(archive).toHaveBeenCalledTimes(1);
  expect(sees(container, TITLE)).toBe(false);
});

describe.each([
  ['ответ потерян', lost, NO_ANSWER],
  ['ошибка сервера', new ApiError(500, 'internal_error'), FAILED],
])('%s', (_name, error, message) => {
  test('закрытие выполнилось: это успех, повтора нет', async () => {
    const { container, client } = await ask();
    archive.mockRejectedValue(error);
    load.mockResolvedValue(ARCHIVED);
    await confirm(container);
    expect(archive).toHaveBeenCalledTimes(1);
    expect(sees(container, TITLE)).toBe(false);
    expect(client.getQueryData(queryKeys.goals.detail(7))).toEqual(ARCHIVED);
    expect(mockShow).not.toHaveBeenCalled();
  });

  test('закрытие не выполнилось: окно с ошибкой, повторяет человек', async () => {
    const { container } = await ask();
    archive.mockRejectedValueOnce(error);
    await confirm(container);
    await wait(60_000);
    expect(archive).toHaveBeenCalledTimes(1);
    expect(sees(container, TITLE) && sees(container, message)).toBe(true);
    const reply = deferred<Goal>();
    archive.mockReturnValueOnce(reply.promise);
    await confirm(container);
    expect(sees(container, message)).toBe(false);
    await act(async () => reply.resolve(ARCHIVED));
    await wait(0);
    expect(archive).toHaveBeenCalledTimes(2);
    expect(sees(container, TITLE)).toBe(false);
  });

  test('и цель не прочиталась: окно с ошибкой', async () => {
    const { container } = await ask();
    archive.mockRejectedValueOnce(error);
    load.mockRejectedValue(lost);
    await confirm(container);
    expect(archive).toHaveBeenCalledTimes(1);
    expect(sees(container, TITLE) && sees(container, message)).toBe(true);
  });
});

test.each(['повтор', 'новое открытие'])(
  'ответ потерян и проверить не вышло, потом цель закрыта (%s): чужим закрытием не называем',
  async (way) => {
    const { container } = await ask();
    archive.mockRejectedValueOnce(lost);
    load.mockRejectedValueOnce(lost);
    await confirm(container);
    expect(sees(container, NO_ANSWER)).toBe(true);
    archive.mockRejectedValueOnce(conflict);
    load.mockResolvedValue(ARCHIVED);
    if (way === 'новое открытие') await tap(container, 'Оставить открытой');
    await confirm(container);
    expect(sees(container, TITLE)).toBe(false);
    expect(buttons(container, 'Закрыть цель')).toHaveLength(0);
    expect(mockShow).not.toHaveBeenCalled();
  },
);

test('пустая цель: свой текст, отправлен ноль', async () => {
  load.mockResolvedValue({ ...GOAL, current_cents: 0 });
  const { container } = await ask();
  expect(sees(container, 'Денег в цели нет. После закрытия открыть её снова нельзя')).toBe(true);
  await confirm(container);
  expect(archive.mock.calls).toEqual([[7, 0]]);
});

test('закрыл второй человек до окна: окна нет, сообщение', async () => {
  const { container } = await renderScreen(<GoalScreen />);
  load.mockResolvedValue(ARCHIVED);
  await tap(container, 'Закрыть цель');
  expect(sees(container, TITLE)).toBe(false);
  expect(mockShow.mock.calls).toEqual([[ALREADY]]);
  expect(buttons(container, 'Закрыть цель')).toHaveLength(0);
});

test.each([
  ['409', conflict],
  ['сумма изменилась, а цель закрыта', changed],
])('закрыл второй человек при открытом окне: %s', async (_name, error) => {
  const { container } = await ask();
  archive.mockRejectedValue(error);
  load.mockResolvedValue(ARCHIVED);
  await confirm(container);
  expect(sees(container, TITLE)).toBe(false);
  expect(mockShow.mock.calls).toEqual([[ALREADY]]);
  expect(jest.mocked(invalidateAfter).mock.calls).toEqual([['goalArchive']]);
});

test('цель удалили: окно закрыто, об удалении скажет экран после обновления', async () => {
  const { container } = await ask();
  archive.mockRejectedValue(new ApiError(404, 'not_found'));
  await confirm(container);
  expect(sees(container, TITLE)).toBe(false);
  expect(jest.mocked(invalidateAfter).mock.calls).toEqual([['goalArchive']]);
  expect(mockShow).not.toHaveBeenCalled();
});

test('цель закрылась в фоне: окна больше нет', async () => {
  const { container, client } = await ask();
  await act(async () => void client.setQueryData(queryKeys.goals.detail(7), ARCHIVED));
  await wait(0);
  expect(sees(container, TITLE)).toBe(false);
});

test('сеанс сменился, пока закрывали: чужой кэш не тронут, сообщений нет', async () => {
  const { container, client } = await ask();
  const reply = deferred<Goal>();
  archive.mockReturnValue(reply.promise);
  await confirm(container);
  renewSession();
  await act(async () => reply.resolve(ARCHIVED));
  await wait(0);
  expect(client.getQueryData(queryKeys.goals.detail(7))).toEqual(GOAL);
  expect(invalidateAfter).not.toHaveBeenCalled();
  expect(mockShow).not.toHaveBeenCalled();
  await confirm(container);
  expect(archive).toHaveBeenCalledTimes(1);
});

test('401: ни ошибки, ни обновления: дальше решает вход', async () => {
  const { container } = await ask();
  archive.mockRejectedValue(new ApiError(401, 'unauthorized'));
  await confirm(container);
  expect(sees(container, FAILED) || sees(container, NO_ANSWER)).toBe(false);
  expect(invalidateAfter).not.toHaveBeenCalled();
  expect(mockShow).not.toHaveBeenCalled();
});

test('чтение, начатое до закрытия, не возвращает прежнюю цель', async () => {
  const { container, client } = await ask();
  const old = deferred<Goal>();
  load.mockReturnValue(old.promise);
  await act(async () => void client.refetchQueries({ queryKey: queryKeys.goals.detail(7) }));
  await confirm(container);
  await act(async () => old.resolve(GOAL));
  await wait(0);
  expect(client.getQueryData(queryKeys.goals.detail(7))).toEqual(ARCHIVED);
});
