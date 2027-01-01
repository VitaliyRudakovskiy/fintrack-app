import { QueryClientProvider } from '@tanstack/react-query';
import { router } from 'expo-router';
import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { getCategories } from '@/api/categories';
import { ApiError, NoResponseError } from '@/api/client';
import { queryKeys } from '@/api/keys';
import { sendMoneyOperation } from '@/api/money';
import { queryClient } from '@/api/queryClient';
import { getSavings, type Savings } from '@/api/savings';
import { resetMoneyState } from '@/api/useMoneyMutation';
import { OperationForm } from '@/components/operation/OperationForm';
import { shortageCents } from '@/components/operation/shortage';
import { useFocusEffectMock as mockFocusEffect } from '@/test-utils/focus';
import { byRole, byText, press, renderUI } from '@/test-utils/render';
import { deferred, wait } from '@/test-utils/screen';

let mockKeys = 0;
const mockStored = new Map<string, string>();
const mockNavigation = { setOptions: jest.fn() };
jest.mock('expo-router', () => ({
  router: { canGoBack: () => true, back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() },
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
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: jest.fn() }) }));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('@/api/auth', () => ({ getMe: async () => ({ id: 1, balance_cents: 128450 }) }));
jest.mock('@/api/categories', () => ({ getCategories: jest.fn() }));
jest.mock('@/api/transactions', () => ({ getTransactions: async () => [] }));
jest.mock('@/api/savings', () => ({ getSavings: jest.fn() }));
jest.mock('@/api/money', () => ({ sendMoneyOperation: jest.fn() }));

const sendMoney = jest.mocked(sendMoneyOperation);
const loadSavings = jest.mocked(getSavings);
const coins = (balance_cents: number): Savings => ({ balance_cents, updated_at: '' });

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  resetMoneyState();
  queryClient.clear();
  mockStored.clear();
  jest.mocked(router.back).mockClear();
  jest
    .mocked(getCategories)
    .mockResolvedValue([
      { id: 2, name: 'Ремонт', type: 'expense', icon: null, color: null },
    ] as never);
  loadSavings.mockReset().mockResolvedValue(coins(345000));
  sendMoney.mockReset().mockResolvedValue({ id: 5 });
});

afterEach(() => {
  queryClient.clear();
  jest.useRealTimers();
});

/** Общий клиент: invalidateAfter обновляет именно его. */
async function show() {
  const { container } = await renderUI(
    <QueryClientProvider client={queryClient}>
      <OperationForm source="savings" />
    </QueryClientProvider>,
  );
  await wait(0);
  return container;
}
const button = (container: TestInstance, start: string) =>
  byRole(container, 'button').find((node) =>
    String(node.props.accessibilityLabel).startsWith(start),
  );
const tap = async (container: TestInstance, ...labels: string[]) => {
  for (const label of labels) await press(button(container, label)!);
};
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const isDisabled = (container: TestInstance, label: string) =>
  button(container, label)!.props.accessibilityState?.disabled === true;

const RECORD = 'Записать расход';
const REFUSED = 'Не удалось записать. Проверьте данные';
const FAILED = 'Не удалось загрузить';
const SHORT = 'Не хватает 150,00';
const TAKE = 'Взять 3\u00A0450,00';
const insufficient = () => new ApiError(409, 'insufficient_funds');

test.each([
  ['savings', 360000, 345000, 15000],
  ['savings', 345001, 345000, 1],
  ['savings', 345000, 345000, null],
  ['savings', 1, 0, 1],
  ['savings', 0, 0, null],
  ['savings', 360000, undefined, null],
  ['personal', 360000, 345000, null],
] as const)('%s: %d из %s, не хватает %s', (source, amount, balance, expected) => {
  expect(shortageCents(source, amount, balance)).toBe(expected);
});

test('не хватает: записать нельзя; «Взять» подставляет остаток, он записывается', async () => {
  const container = await show();
  await tap(container, '3', '6', '0', '0');
  // Без категории кнопка просит её: нехватку показывает полоса.
  expect(isDisabled(container, 'Выберите категорию')).toBe(true);
  await tap(container, 'Ремонт');
  expect(sees(container, SHORT)).toBe(true);
  expect(isDisabled(container, RECORD)).toBe(true);
  // «Станет» ниже нуля у копилки не бывает.
  expect(button(container, 'Общая копилка')!.props.accessibilityLabel).toBe(
    'Общая копилка: 3450 рублей',
  );
  await tap(container, RECORD);
  expect(sendMoney).not.toHaveBeenCalled();

  await tap(container, TAKE);
  expect(sees(container, SHORT)).toBe(false);
  expect(button(container, 'Общая копилка')!.props.accessibilityLabel).toMatch(/станет 0 рублей$/);
  await tap(container, RECORD);
  await wait(0);
  expect(sendMoney.mock.calls[0][0].body.amount_cents).toBe(345000);
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('пока операция отправляется, «Не хватает» не мелькает, хотя остаток уже меньше суммы', async () => {
  const container = await show();
  await tap(container, '3', '0', '0', '0', 'Ремонт');
  const reply = deferred<unknown>();
  sendMoney.mockReturnValueOnce(reply.promise as never);
  await tap(container, RECORD);
  await wait(0);
  await act(async () => queryClient.setQueryData(queryKeys.savings, coins(45000)));
  await wait(0);
  expect(container.queryAll((node) => /Не хватает/.test(node.children.join('')))).toHaveLength(0);
  await act(async () => reply.resolve({ id: 5 }));
  await wait(0);
  expect(container.queryAll((node) => /Не хватает/.test(node.children.join('')))).toHaveLength(0);
});

test('ошибку убирают и стирание цифры, и другой источник', async () => {
  const container = await show();
  await tap(container, '3', '6', '0', '0', 'Ремонт');
  await tap(container, 'Стереть');
  expect(sees(container, SHORT)).toBe(false);
  expect(isDisabled(container, RECORD)).toBe(false);
  await tap(container, '0');
  expect(sees(container, SHORT)).toBe(true);
  await tap(container, 'Общая копилка');
  await press(byRole(container, 'radio')[0]);
  await wait(1000);
  expect(sees(container, SHORT)).toBe(false);
  expect(isDisabled(container, RECORD)).toBe(false);
});

test('пустая копилка: брать нечего', async () => {
  loadSavings.mockResolvedValue(coins(0));
  const container = await show();
  await tap(container, '5', 'Ремонт');
  expect(sees(container, 'Не хватает 5,00')).toBe(true);
  expect(button(container, 'Взять')).toBeUndefined();
  expect(isDisabled(container, RECORD)).toBe(true);
});

describe('сервер отказал: денег в копилке уже нет', () => {
  const refuse = async () => {
    const container = await show();
    await tap(container, '3', '0', '0', '0', 'Ремонт');
    const fresh = deferred<Savings>();
    loadSavings.mockReturnValueOnce(fresh.promise);
    sendMoney.mockRejectedValueOnce(insufficient());
    await tap(container, RECORD);
    await wait(0);
    // Прежний остаток уже неверен, пока новый не пришёл, повторять нечего.
    expect(isDisabled(container, RECORD)).toBe(true);
    await tap(container, RECORD);
    expect(sendMoney).toHaveBeenCalledTimes(1);
    // Ответ приходит позже отказа: время данных другое.
    await wait(5);
    return { container, fresh };
  };

  test('новый остаток меньше: «Не хватает» по нему', async () => {
    const { container, fresh } = await refuse();
    await act(async () => fresh.resolve(coins(200000)));
    await wait(1);
    expect(sees(container, 'Не хватает 1\u00A0000,00')).toBe(true);
    expect(sees(container, REFUSED)).toBe(false);
    expect(isDisabled(container, RECORD)).toBe(true);
    await tap(container, 'Взять 2\u00A0000,00', RECORD);
    await wait(0);
    expect(sendMoney.mock.calls[1][0].body.amount_cents).toBe(200000);
    expect(sendMoney.mock.calls[1][0].key).not.toBe(sendMoney.mock.calls[0][0].key);
  });

  test('копилку успели пополнить: общий отказ, записать снова можно', async () => {
    const { container, fresh } = await refuse();
    await act(async () => fresh.resolve(coins(300000)));
    await wait(1);
    expect(sees(container, REFUSED)).toBe(true);
    expect(isDisabled(container, RECORD)).toBe(false);
  });

  test('перечитать не удалось: общий отказ, полоса загрузки, кнопка активна', async () => {
    const { container, fresh } = await refuse();
    await act(async () => fresh.reject(new ApiError(400, 'x')));
    await wait(1);
    expect(sees(container, REFUSED) && sees(container, FAILED)).toBe(true);
    expect(isDisabled(container, RECORD)).toBe(false);
    loadSavings.mockResolvedValue(coins(100000));
    await wait(5);
    await tap(container, 'Повторить');
    await wait(1);
    expect(sees(container, FAILED)).toBe(false);
    expect(sees(container, 'Не хватает 2\u00A0000,00')).toBe(true);
  });
});

test('копилка не загрузилась, результат неизвестен: «Повторить» одна и до повтора, и во время него', async () => {
  loadSavings.mockRejectedValue(new ApiError(400, 'x'));
  const container = await show();
  await tap(container, '3', 'Ремонт');
  sendMoney.mockRejectedValueOnce(new NoResponseError('network', null));
  await tap(container, RECORD);
  await wait(1);
  const repeats = () =>
    byRole(container, 'button').filter((node) => node.props.accessibilityLabel === 'Повторить');
  expect(repeats()).toHaveLength(1);
  const reply = deferred<unknown>();
  sendMoney.mockReturnValueOnce(reply.promise as never);
  await tap(container, 'Повторить');
  expect(repeats()).toHaveLength(1);
  expect(sees(container, FAILED)).toBe(false);
  await act(async () => reply.resolve({ id: 5 }));
  await wait(0);
});

test('нет ответа: остаток уже мог уменьшиться, нехватки нет, повтор доступен', async () => {
  const container = await show();
  await tap(container, '3', '0', '0', '0', 'Ремонт');
  loadSavings.mockResolvedValue(coins(45000));
  sendMoney.mockRejectedValueOnce(new NoResponseError('network', null));
  await tap(container, RECORD);
  await wait(1);
  expect(queryClient.getQueryData(queryKeys.savings)).toEqual(coins(45000));
  expect(byText(container, 'Нет ответа. Повтор не спишет деньги дважды.')).toHaveLength(1);
  expect(container.queryAll((node) => /Не хватает/.test(node.children.join('')))).toHaveLength(0);
  expect(isDisabled(container, 'Повторить')).toBe(false);
  await tap(container, 'Повторить');
  await wait(0);
  expect(sendMoney.mock.calls[1]).toEqual(sendMoney.mock.calls[0]);
});
