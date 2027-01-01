import { router } from 'expo-router';
import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { ApiError, NoResponseError } from '@/api/client';
import { sendMoneyOperation } from '@/api/money';
import { resetMoneyState } from '@/api/useMoneyMutation';
import { DepositForm } from '@/components/operation/DepositForm';
import { useFocusEffectMock as mockFocusEffect } from '@/test-utils/focus';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

let mockKeys = 0;
const mockStored = new Map<string, string>();
const mockNavigation = { setOptions: jest.fn() };
jest.mock('expo-router', () => ({
  router: { canGoBack: () => true, back: jest.fn(), dismissTo: jest.fn() },
  useNavigation: () => mockNavigation,
  usePreventRemove: jest.fn(),
  useIsFocused: () => true,
  useFocusEffect: (effect: () => void) => mockFocusEffect(effect),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => `bbbbbbbb-0000-4000-8000-00000000000${++mockKeys}`,
}));
jest.mock('@/lib/storage', () => ({
  getItem: async (key: string) => ({ ok: true, value: mockStored.get(key) ?? null }),
  setItem: async (key: string, value: string) => Boolean(mockStored.set(key, value)),
  removeItem: async (key: string) => mockStored.delete(key) || true,
}));
const mockShow = jest.fn();
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: mockShow }) }));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('@/api/auth', () => ({ getMe: async () => ({ id: 1, balance_cents: 124180 }) }));
jest.mock('@/api/savings', () => ({ getSavings: jest.fn(async () => ({ balance_cents: 1 })) }));
jest.mock('@/api/goals', () => ({
  getGoals: async () => [{ id: 7, name: 'Ноутбук', current_cents: 124000, status: 'active' }],
}));
jest.mock('@/api/money', () => ({ sendMoneyOperation: jest.fn() }));
jest.mock('@/api/invalidate', () => ({ invalidateAfter: async () => {} }));

const sendMoney = jest.mocked(sendMoneyOperation);
const lost = () => new NoResponseError('network', null);

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  resetMoneyState();
  mockStored.clear();
  mockKeys = 0;
  jest.mocked(router.back).mockClear();
  mockShow.mockClear();
  sendMoney.mockReset().mockResolvedValue({ id: 5, amount_cents: 500 });
});

afterEach(() => {
  jest.useRealTimers();
});

const button = (container: TestInstance, label: string) =>
  byRole(container, 'button').find((node) => node.props.accessibilityLabel === label);
const tap = async (container: TestInstance, ...labels: string[]) => {
  for (const label of labels) await press(button(container, label)!);
};
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const state = (container: TestInstance, label: string) =>
  button(container, label)?.props.accessibilityState ?? {};
const note = (container: TestInstance) =>
  container.queryAll((node) => node.props.placeholder === 'Заметка')[0];

const NO_RESPONSE = 'Нет ответа. Повтор не спишет деньги дважды.';

describe.each([
  ['В копилку', {}, 'Копилка', 'Пополнить копилку', { kind: 'savingsDeposit' }],
  ['Ноутбук', { goalId: '7' }, 'Ноутбук', 'Пополнить цель', { kind: 'goalDeposit', goalId: 7 }],
])('%s', (title, params, chip, submit, sent) => {
  const lose = async () => {
    const view = await renderScreen(<DepositForm {...params} />);
    await tap(view.container, '5');
    await act(async () => note(view.container).props.onChangeText('С премии'));
    sendMoney.mockRejectedValueOnce(lost());
    await tap(view.container, submit);
    await wait(0);
    return view;
  };

  test('повтор снизу с тем же ключом, обрыв повторяется, два нажатия это одна отправка', async () => {
    const { container } = await lose();
    expect(sees(container, NO_RESPONSE)).toBe(true);
    expect(button(container, submit)).toBeUndefined();

    const reply = deferred<unknown>();
    sendMoney.mockReturnValueOnce(reply.promise as never);
    const repeat = button(container, 'Повторить')!;
    await act(async () => {
      repeat.props.onClick({ nativeEvent: {} });
      repeat.props.onClick({ nativeEvent: {} });
    });
    await wait(0);
    expect(sees(container, NO_RESPONSE)).toBe(true);
    expect(state(container, 'Повторить')).toMatchObject({ busy: true });
    await tap(container, 'Повторить');
    expect(sendMoney).toHaveBeenCalledTimes(2);

    await act(async () => reply.reject(lost()));
    await wait(0);
    expect(sees(container, NO_RESPONSE)).toBe(true);
    expect(state(container, 'Повторить')).toMatchObject({ busy: false });
    expect(mockShow).not.toHaveBeenCalled();
    await tap(container, 'Повторить');
    await wait(0);
    expect(mockShow.mock.calls).toEqual([
      [expect.objectContaining({ message: `${title}: 5,00`, actionLabel: 'Отменить' })],
    ]);
    expect(sendMoney).toHaveBeenCalledTimes(3);
    expect(sendMoney.mock.calls[0][0]).toMatchObject({
      ...sent,
      body: { amount_cents: 500, note: 'С премии' },
    });
    for (const [next] of sendMoney.mock.calls) expect(next).toEqual(sendMoney.mock.calls[0][0]);
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(mockStored.size).toBe(0);
  });

  test('ввод не меняется, «станет» нет', async () => {
    const { container } = await lose();
    for (const label of ['1', 'Стереть', 'Копилка', 'Ноутбук']) {
      expect([label, state(container, label).disabled]).toEqual([label, true]);
    }
    expect(note(container).props).toMatchObject({ value: 'С премии', editable: false });
    expect(state(container, chip)).toMatchObject({ selected: true });
    const spoken = container.queryAll((node) => /станет/.test(String(node.props['aria-label'])));
    expect(spoken).toHaveLength(0);
  });

  test('отказ на повторе отпирает ввод, новая отправка идёт с новым ключом', async () => {
    const { container } = await lose();
    sendMoney.mockRejectedValueOnce(new ApiError(400, 'validation_error'));
    await tap(container, 'Повторить');
    await wait(0);
    expect(sees(container, 'Не удалось пополнить. Попробуйте ещё раз')).toBe(true);
    await tap(container, '1', submit);
    await wait(0);
    const [first, second, third] = sendMoney.mock.calls.map(([operation]) => operation);
    expect(second).toEqual(first);
    expect(third).toMatchObject({ ...sent, body: { amount_cents: 5100, note: 'С премии' } });
    expect(third.key).not.toBe(first.key);
  });

  test('ключ уже занят: повтора нет, обычная кнопка неактивна', async () => {
    const { container } = await lose();
    sendMoney.mockRejectedValueOnce(new ApiError(409, 'idempotency_conflict'));
    await tap(container, 'Повторить');
    await wait(0);
    expect(button(container, 'Повторить')).toBeUndefined();
    expect(button(container, 'Открыть накопления')).toBeDefined();
    expect(state(container, submit)).toMatchObject({ disabled: true });
  });

  test('после перезапуска с другой целью в адресе: форма показывает и повторяет прежнее', async () => {
    const first = await lose();
    await first.rerender(null);
    resetMoneyState();
    const { container } = await renderScreen(<DepositForm goalId="8" amount="700" />);
    expect(state(container, chip)).toMatchObject({ selected: true });
    expect(sees(container, '5,00') && note(container).props.value === 'С премии').toBe(true);
    await tap(container, 'Повторить');
    await wait(0);
    expect(sendMoney.mock.calls[1]).toEqual(sendMoney.mock.calls[0]);
  });
});

test('копилка не загрузилась, а пополнение ждёт повтора: «Повторить» одна', async () => {
  const { getSavings } = jest.requireMock('@/api/savings');
  getSavings.mockRejectedValue(new Error('нет сети'));
  const { container } = await renderScreen(<DepositForm />);
  sendMoney.mockRejectedValueOnce(lost());
  await tap(container, '5', 'Пополнить копилку');
  await wait(0);
  const repeats = byRole(container, 'button').filter(
    (node) => node.props.accessibilityLabel === 'Повторить',
  );
  expect(repeats).toHaveLength(1);
});
