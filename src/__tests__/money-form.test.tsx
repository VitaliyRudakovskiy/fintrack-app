import { router, usePreventRemove } from 'expo-router';
import { act, useEffect } from 'react';

import { NotSentError, useMoneyMutation, type MoneyState } from '@/api/useMoneyMutation';
import { useMoneyForm } from '@/components/operation/useMoneyForm';
import { renderUI } from '@/test-utils/render';
import { deferred } from '@/test-utils/screen';

const mockShow = jest.fn();
const mockNavigation = { setOptions: jest.fn() };
jest.mock('expo-router', () => ({
  router: { canGoBack: () => true, back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() },
  useNavigation: () => mockNavigation,
  usePreventRemove: jest.fn(),
}));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: mockShow }) }));
jest.mock('@/api/useMoneyMutation', () => ({
  ...jest.requireActual<object>('@/api/useMoneyMutation'),
  useMoneyMutation: jest.fn(),
}));

const IDLE: MoneyState = { status: 'idle', operation: null, error: null, data: null };
const EXPIRED: MoneyState = { ...IDLE, status: 'expired' };
const INPUT = { body: { amount_cents: 100 } };
const submit = jest.fn<Promise<MoneyState>, []>();
const retry = jest.fn<Promise<MoneyState>, []>();
const discard = jest.fn<Promise<boolean>, []>();

let form: ReturnType<typeof useMoneyForm<'savingsDeposit'>>;
const see = (next: typeof form) => {
  form = next;
};

function Probe() {
  const next = useMoneyForm('savingsDeposit', 1);
  useEffect(() => see(next));
  return null;
}

const mutation = (state: MoneyState) =>
  jest.mocked(useMoneyMutation).mockReturnValue({ ...state, submit, retry, discard } as never);

async function show(state: MoneyState) {
  mutation(state);
  return renderUI(<Probe />);
}

beforeEach(() => {
  for (const mock of [mockShow, submit, retry, discard, router.back, router.dismissTo]) {
    (mock as jest.Mock).mockReset();
  }
});

test('операция записана: форма заперта, даже если общее состояние уже сброшено', async () => {
  const { rerender } = await show({ ...IDLE, status: 'done' });
  const closing = { closeBlocked: true, locked: true, sending: true, showsNext: false };
  expect(form).toMatchObject(closing);
  expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(false);
  expect(router.back).toHaveBeenCalledTimes(1);

  mutation(IDLE);
  await rerender(<Probe />);
  expect(form).toMatchObject(closing);
});

test('новая отправка сразу убирает прежний отказ', async () => {
  await show(IDLE);
  submit.mockResolvedValueOnce({
    ...IDLE,
    status: 'failed',
    error: new NotSentError('pending', 'transaction'),
  });
  await act(async () => void (await form.send(INPUT)));
  expect(form.banner?.actionLabel).toBe('Открыть');
  await act(async () => form.banner?.onAction?.());
  expect(jest.mocked(router.replace).mock.calls).toEqual([['/operation/new']]);
  submit.mockReturnValueOnce(new Promise(() => {}));
  await act(async () => void form.send(INPUT));
  expect(form.banner).toBeNull();
});

test('операцию не удалось забыть: перехода нет, сообщение снизу, можно повторить', async () => {
  await show(EXPIRED);
  discard.mockResolvedValue(false);
  await act(async () => form.banner?.onAction?.());
  expect(router.dismissTo).not.toHaveBeenCalled();
  expect(mockShow.mock.calls).toEqual([
    [{ message: 'Не получилось. Попробуйте ещё раз', tone: 'error' }],
  ]);
  expect(form.banner?.actionLabel).toBe('Открыть');
});

test('второе нажатие, пока операция забывается: один discard, ложной ошибки нет', async () => {
  const slow = deferred<boolean>();
  // Второй вызов занятое хранилище отклоняет сразу.
  discard.mockReturnValueOnce(slow.promise).mockResolvedValue(false);
  await show(EXPIRED);
  const leave = form.banner?.onAction;
  await act(async () => {
    leave?.();
    leave?.();
  });
  await act(async () => form.banner?.onAction?.());
  expect(discard).toHaveBeenCalledTimes(1);
  expect(mockShow).not.toHaveBeenCalled();
  expect(form.locked).toBe(true);

  await act(async () => slow.resolve(true));
  expect(jest.mocked(router.dismissTo).mock.calls).toEqual([['/savings']]);
  expect(form.locked).toBe(true);
});

test('повтор, пока операция забывается, ничего не отправляет; после неудачи снова доступен', async () => {
  const slow = deferred<boolean>();
  discard.mockReturnValueOnce(slow.promise);
  const unknown: MoneyState = { ...IDLE, status: 'noResponse' };
  retry.mockResolvedValue(unknown);
  await show(unknown);
  await act(async () => {
    void form.leave();
    expect(await form.repeat()).toBeNull();
  });
  await act(async () => void (await form.repeat()));
  expect(retry).not.toHaveBeenCalled();
  await act(async () => slow.resolve(false));
  await act(async () => void (await form.repeat()));
  expect(retry).toHaveBeenCalledTimes(1);
});

test('после неудачи «Открыть» снова работает', async () => {
  await show(EXPIRED);
  discard.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  await act(async () => form.banner?.onAction?.());
  await act(async () => form.banner?.onAction?.());
  expect(discard).toHaveBeenCalledTimes(2);
  expect(router.dismissTo).toHaveBeenCalledTimes(1);
});

test('операция забыта: переход к списку, прежний ввод не отпирается', async () => {
  const slow = deferred<boolean>();
  discard.mockReturnValue(slow.promise);
  const { rerender } = await show(EXPIRED);
  await act(async () => form.banner?.onAction?.());
  mutation(IDLE);
  await rerender(<Probe />);
  expect(form).toMatchObject({ locked: true, showsNext: false });
  await act(async () => slow.resolve(true));
  expect(jest.mocked(router.dismissTo).mock.calls).toEqual([['/savings']]);
  expect(mockShow).not.toHaveBeenCalled();
  expect(form.locked).toBe(true);
});
