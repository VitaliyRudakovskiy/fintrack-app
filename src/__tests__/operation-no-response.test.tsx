import { router } from 'expo-router';
import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { getCategories } from '@/api/categories';
import { ApiError, NoResponseError } from '@/api/client';
import { sendMoneyOperation } from '@/api/money';
import { resetMoneyState } from '@/api/useMoneyMutation';
import { OperationForm } from '@/components/operation/OperationForm';
import { getItem } from '@/lib/storage';
import { useFocusEffectMock as mockFocusEffect } from '@/test-utils/focus';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

let mockKeys = 0;
const mockShow = jest.fn();
const mockStored = new Map<string, string>();
const mockNavigation = { setOptions: jest.fn() };
jest.mock('expo-router', () => ({
  router: { canGoBack: () => true, back: jest.fn() },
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
  getItem: jest.fn(async (key: string) => ({ ok: true, value: mockStored.get(key) ?? null })),
  setItem: async (key: string, value: string) => Boolean(mockStored.set(key, value)),
  removeItem: async (key: string) => mockStored.delete(key) || true,
}));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: mockShow }) }));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('@/api/auth', () => ({ getMe: async () => ({ id: 1, balance_cents: 128450 }) }));
jest.mock('@/api/categories', () => ({ getCategories: jest.fn() }));
jest.mock('@/api/transactions', () => ({ getTransactions: async () => [] }));
jest.mock('@/api/savings', () => ({ getSavings: async () => ({ balance_cents: 500000 }) }));
jest.mock('@/api/money', () => ({ sendMoneyOperation: jest.fn() }));
jest.mock('@/api/invalidate', () => ({ invalidateAfter: async () => {} }));

const sendMoney = jest.mocked(sendMoneyOperation);
const lost = () => new NoResponseError('network', null);

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  resetMoneyState();
  mockStored.clear();
  mockKeys = 0;
  mockShow.mockClear();
  jest.mocked(router.back).mockClear();
  jest.mocked(getCategories).mockResolvedValue([
    { id: 2, name: 'Кафе', type: 'expense', icon: null, color: null },
    { id: 3, name: 'Зарплата', type: 'income', icon: null, color: null },
  ] as never);
  sendMoney.mockReset().mockResolvedValue({ id: 5 });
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

const NO_RESPONSE = 'Нет ответа. Повтор не спишет деньги дважды.';
const KINDS: [string, object, string, string, number][] = [
  ['расход', {}, 'Кафе', 'Записать расход', 2],
  ['доход', { type: 'income' }, 'Зарплата', 'Записать доход', 3],
  ['трата из копилки', { source: 'savings' }, 'Кафе', 'Записать расход', 2],
];

describe.each(KINDS)('%s', (_name, params, category, record, id) => {
  const lose = async () => {
    const { container } = await renderScreen(<OperationForm {...params} />);
    await tap(container, '5', category);
    sendMoney.mockRejectedValueOnce(lost());
    await tap(container, record);
    await wait(0);
    return container;
  };

  test('повтор снизу уходит с тем же ключом, второе нажатие ничего не шлёт', async () => {
    const container = await lose();
    expect(sees(container, NO_RESPONSE)).toBe(true);
    expect(button(container, record)).toBeUndefined();

    const reply = deferred<unknown>();
    sendMoney.mockReturnValueOnce(reply.promise as never);
    const repeat = button(container, 'Повторить')!;
    await act(async () => {
      repeat.props.onClick({ nativeEvent: {} });
      repeat.props.onClick({ nativeEvent: {} });
    });
    await wait(0);
    expect(sendMoney).toHaveBeenCalledTimes(2);
    // Повтор идёт: тот же баннер, на кнопке индикатор.
    expect(sees(container, NO_RESPONSE)).toBe(true);
    expect(state(container, 'Повторить')).toMatchObject({ busy: true });
    await tap(container, 'Повторить');
    expect(sendMoney).toHaveBeenCalledTimes(2);

    await act(async () => reply.reject(lost()));
    await wait(0);
    expect(sees(container, NO_RESPONSE)).toBe(true);
    expect(state(container, 'Повторить')).toMatchObject({ busy: false });

    expect(mockShow).not.toHaveBeenCalled();

    sendMoney.mockResolvedValueOnce({ id: 5, amount_cents: 500, category_id: id });
    await tap(container, 'Повторить');
    await wait(0);
    expect(mockShow.mock.calls).toEqual([
      [
        expect.objectContaining({
          message: `Записано: ${category}, 5,00`,
          actionLabel: 'Отменить',
        }),
      ],
    ]);
    expect(sendMoney).toHaveBeenCalledTimes(3);
    for (const [sent] of sendMoney.mock.calls) expect(sent).toEqual(sendMoney.mock.calls[0][0]);
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(sees(container, NO_RESPONSE)).toBe(false);
    expect(mockStored.size).toBe(0);
  });

  test('ввод не меняется', async () => {
    const container = await lose();
    for (const label of ['1', 'Стереть', category, 'Все', 'Сегодня']) {
      expect([label, state(container, label).disabled]).toEqual([label, true]);
    }
    expect(
      container.queryAll((node) => node.props.placeholder === 'Заметка')[0].props.editable,
    ).toBe(false);
    for (const tab of byRole(container, 'tab')) await press(tab);
    expect(state(container, category)).toMatchObject({ selected: true });
  });

  test('отказ на повторе отпирает ввод, новая отправка идёт с новым ключом', async () => {
    const container = await lose();
    sendMoney.mockRejectedValueOnce(new ApiError(400, 'invalid_input'));
    await tap(container, 'Повторить');
    await wait(0);
    expect(sees(container, 'Не удалось записать. Проверьте данные')).toBe(true);
    expect(sees(container, NO_RESPONSE)).toBe(false);
    expect(state(container, category)).toMatchObject({ selected: true });
    await tap(container, '1', record);
    await wait(0);
    const [first, second, third] = sendMoney.mock.calls.map(([sent]) => sent);
    expect(second).toEqual(first);
    expect(third.key).not.toBe(first.key);
    expect(third.body).toEqual({ ...first.body, amount_cents: 5100 });
  });

  test('ключ уже занят: повтора нет', async () => {
    const container = await lose();
    sendMoney.mockRejectedValueOnce(new ApiError(409, 'idempotency_conflict'));
    await tap(container, 'Повторить');
    await wait(0);
    expect(button(container, 'Повторить')).toBeUndefined();
    expect(button(container, 'Открыть операции')).toBeDefined();
    expect(state(container, record)).toMatchObject({ disabled: true });
    expect(state(container, '1')).toMatchObject({ disabled: true });
  });

  test('повтор не ушёл: тот же баннер и та же кнопка', async () => {
    const container = await lose();
    jest.mocked(getItem).mockResolvedValueOnce({ ok: false });
    await tap(container, 'Повторить');
    await wait(0);
    expect(sendMoney).toHaveBeenCalledTimes(1);
    expect(sees(container, NO_RESPONSE)).toBe(true);
    expect(state(container, 'Повторить')).toMatchObject({ busy: false });
  });
});
