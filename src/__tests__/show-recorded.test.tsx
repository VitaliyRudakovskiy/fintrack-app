import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { cancelOperation } from '@/api/cancelOperation';
import { ApiError, NoResponseError } from '@/api/client';
import { currentSession, renewSession } from '@/api/currentSession';
import { invalidateAfter } from '@/api/invalidate';
import type { Transaction } from '@/api/transactions';
import { showRecorded } from '@/components/operation/showRecorded';
import { SnackbarProvider, useSnackbar } from '@/components/ui/Snackbar';
import { byRole, byText, press, renderUI } from '@/test-utils/render';
import { deferred } from '@/test-utils/screen';

jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/api/cancelOperation', () => ({ cancelOperation: jest.fn() }));
jest.mock('@/api/invalidate', () => ({ invalidateAfter: jest.fn(async () => {}) }));

const cancel = jest.mocked(cancelOperation);
const invalidate = jest.mocked(invalidateAfter);

const TRANSACTION: Transaction = {
  id: 7,
  amount_cents: 4270,
  type: 'expense',
  category_id: 2,
  date: '2026-12-30',
  note: '',
  author_id: 1,
  source: 'manual',
  created_at: '',
};
const RECORDED = 'Записано: Продукты, 42,70';
const CANCELLED = 'Операция отменена';
const FAILED = 'Не удалось отменить. Удалите её в операциях';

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
  cancel.mockReset().mockResolvedValue('done');
  invalidate.mockClear();
});

afterEach(() => {
  jest.useRealTimers();
});

const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const action = (container: TestInstance) => byRole(container, 'button')[0];

async function show(
  transaction: Partial<Transaction> = {},
  { name = 'Продукты', session = currentSession() }: { name?: string; session?: object } = {},
) {
  const { container } = await renderUI(
    <SnackbarProvider>
      <Probe />
    </SnackbarProvider>,
  );
  await act(async () =>
    showRecorded(snackbar, { ...TRANSACTION, ...transaction }, name || undefined, session),
  );
  return container;
}

test('категория и сумма без знака, неизвестная категория пропущена', async () => {
  expect(sees(await show(), RECORDED)).toBe(true);
  expect(sees(await show({ type: 'income' }), RECORDED)).toBe(true);
  expect(sees(await show({}, { name: '' }), 'Записано: 42,70')).toBe(true);
});

test.each([
  ['manual', 'transaction'],
  ['savings_spend', 'savingsSpend'],
] as const)('%s: отменена, данные перечитаны', async (source, kind) => {
  const container = await show({ source });
  await press(action(container));
  expect(cancel).toHaveBeenCalledTimes(1);
  expect(cancel.mock.calls[0][0]).toMatchObject({ id: 7, source });
  expect(sees(container, CANCELLED)).toBe(true);
  expect(action(container)).toBeUndefined();
  expect(invalidate.mock.calls).toEqual([[kind]]);
});

test('двойное нажатие: один запрос', async () => {
  const reply = deferred<'done'>();
  cancel.mockReturnValue(reply.promise);
  const container = await show();
  await act(async () => {
    action(container).props.onClick({ nativeEvent: {} });
    action(container).props.onClick({ nativeEvent: {} });
  });
  expect(action(container).props.accessibilityState).toMatchObject({ busy: true });
  await act(async () => reply.resolve('done'));
  expect(cancel).toHaveBeenCalledTimes(1);
});

test.each([new ApiError(409, 'conflict'), new NoResponseError('network', null)])(
  '%s: отказ без повтора, данные перечитаны',
  async (error) => {
    cancel.mockRejectedValue(error);
    const container = await show();
    await press(action(container));
    expect(sees(container, FAILED)).toBe(true);
    expect(action(container)).toBeUndefined();
    expect(invalidate).toHaveBeenCalledTimes(1);
  },
);

test('ответ пришёл после выхода: сообщения нет', async () => {
  const session = currentSession();
  renewSession();
  expect(byRole(await show({}, { session }), 'button')).toHaveLength(0);
});

test('вошёл другой профиль: прежняя кнопка ничего не отменяет', async () => {
  const container = await show();
  renewSession();
  await press(action(container));
  expect(cancel).not.toHaveBeenCalled();
});

test('вышли, пока операция отменялась: сообщения и обновления нет', async () => {
  const reply = deferred<'done'>();
  cancel.mockReturnValue(reply.promise);
  const container = await show();
  await press(action(container));
  renewSession();
  await act(async () => reply.resolve('done'));
  expect(sees(container, CANCELLED)).toBe(false);
  expect(invalidate).not.toHaveBeenCalled();
});

test('сеанс закончился во время отмены: сообщения об отказе нет', async () => {
  cancel.mockRejectedValue(new ApiError(401, 'unauthorized'));
  const container = await show();
  await press(action(container));
  expect(sees(container, FAILED)).toBe(false);
  expect(invalidate).not.toHaveBeenCalled();
});
