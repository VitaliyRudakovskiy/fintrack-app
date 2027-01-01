import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { cancelDeposit, type CancelOutcome, type CancelTarget } from '@/api/cancelDeposit';
import { currentSession, renewSession } from '@/api/currentSession';
import { invalidateAfter } from '@/api/invalidate';
import { showDeposited } from '@/components/deposit/showDeposited';
import { SnackbarProvider, useSnackbar } from '@/components/ui/Snackbar';
import { byRole, byText, press, renderUI } from '@/test-utils/render';
import { deferred } from '@/test-utils/screen';

jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/api/cancelDeposit', () => ({ cancelDeposit: jest.fn() }));
jest.mock('@/api/invalidate', () => ({ invalidateAfter: jest.fn(async () => {}) }));

const cancel = jest.mocked(cancelDeposit);
const invalidate = jest.mocked(invalidateAfter);
const SAVINGS = { kind: 'savingsDeposit', id: 5 } as const;
const GOAL = { kind: 'goalDeposit', id: 6, goalId: 7 } as const;
const CANCELLED = 'Пополнение отменено';

let snackbar: ReturnType<typeof useSnackbar>;
const see = (next: typeof snackbar) => {
  snackbar = next;
};
function Probe() {
  see(useSnackbar());
  return null;
}

beforeEach(() => {
  jest.useFakeTimers();
  cancel.mockReset().mockResolvedValue('cancelled');
  invalidate.mockClear();
});

afterEach(() => {
  jest.useRealTimers();
});

const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
/** Тексты сообщений, которые сейчас на экране. */
const messages = (root: TestInstance) =>
  byRole(root, 'status')[0]
    .queryAll((node) => node.type === 'Text')
    .map((node) => node.children.join(''))
    .filter((text) => text !== 'Отменить');
const action = (container: TestInstance) => byRole(container, 'button')[0];

async function show(target: CancelTarget = SAVINGS, name?: string, session = currentSession()) {
  const { container } = await renderUI(
    <SnackbarProvider>
      <Probe />
    </SnackbarProvider>,
  );
  await act(async () => showDeposited(snackbar, target, 20000, name, session));
  return container;
}

test('куда и сколько; неизвестная цель без названия', async () => {
  expect(sees(await show(), 'В копилку: 200,00')).toBe(true);
  expect(sees(await show(GOAL, 'Велопоход'), 'Велопоход: 200,00')).toBe(true);
  expect(sees(await show(GOAL), 'Цель: 200,00')).toBe(true);
});

test.each([SAVINGS, GOAL])(
  '$kind: два нажатия это один запрос, затем данные перечитаны',
  async (target) => {
    const reply = deferred<CancelOutcome>();
    cancel.mockReturnValue(reply.promise);
    const container = await show(target);
    await act(async () => {
      action(container).props.onClick({ nativeEvent: {} });
      action(container).props.onClick({ nativeEvent: {} });
    });
    expect(action(container).props.accessibilityState).toMatchObject({ busy: true });
    await act(async () => reply.resolve('cancelled'));
    expect(cancel.mock.calls).toEqual([[target]]);
    expect(sees(container, CANCELLED)).toBe(true);
    expect(action(container)).toBeUndefined();
    expect(invalidate.mock.calls).toEqual([[target.kind]]);
  },
);

test.each([
  ['spent', 'Деньги из копилки уже потрачены'],
  ['archived', 'Цель уже закрыта'],
  ['failed', 'Не удалось отменить. Попробуйте в списке пополнений'],
] as const)('%s: «%s», данные перечитаны', async (outcome, text) => {
  cancel.mockResolvedValue(outcome);
  const container = await show();
  await press(action(container));
  expect(sees(container, text) && !sees(container, CANCELLED)).toBe(true);
  expect(invalidate).toHaveBeenCalledTimes(1);
});

test('вошёл другой профиль: прежняя кнопка ничего не отменяет', async () => {
  const container = await show();
  renewSession();
  await press(action(container));
  expect(cancel).not.toHaveBeenCalled();
});

test('вышли раньше ответа, во время отмены или из-за неё: сообщения нет', async () => {
  const session = currentSession();
  renewSession();
  expect(action(await show(SAVINGS, undefined, session))).toBeUndefined();

  const reply = deferred<CancelOutcome>();
  cancel.mockReturnValueOnce(reply.promise);
  const second = await show();
  await press(action(second));
  renewSession();
  await act(async () => reply.resolve('cancelled'));
  expect(sees(second, CANCELLED)).toBe(false);

  cancel.mockResolvedValueOnce('signedOut');
  const third = await show();
  await press(action(third));
  expect(messages(third)).toEqual(['В копилку: 200,00']);
  expect(invalidate).not.toHaveBeenCalled();
});
