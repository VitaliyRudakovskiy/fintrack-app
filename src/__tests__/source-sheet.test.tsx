import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { getMe } from '@/api/auth';
import { getCategories } from '@/api/categories';
import { ApiError, NoResponseError } from '@/api/client';
import { sendMoneyOperation } from '@/api/money';
import { getSavings } from '@/api/savings';
import { resetMoneyState } from '@/api/useMoneyMutation';
import NewOperationScreen from '@/app/operation/new';
import type { PendingOperation } from '@/lib/pendingOperationStorage';
import { STORAGE_KEYS } from '@/lib/storageKeys';
import { useFocusEffectMock as mockFocusEffect } from '@/test-utils/focus';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

let mockParams: { source?: string; type?: string };
let mockKeys = 0;
const mockStored = new Map<string, string>();
const mockNavigation = { setOptions: jest.fn() };
jest.mock('expo-router', () => ({
  router: { canGoBack: () => true, back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() },
  useLocalSearchParams: () => mockParams,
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
jest.mock('@/api/auth', () => ({ getMe: jest.fn() }));
jest.mock('@/api/categories', () => ({ getCategories: jest.fn() }));
jest.mock('@/api/transactions', () => ({ getTransactions: async () => [] }));
jest.mock('@/api/savings', () => ({ getSavings: jest.fn() }));
jest.mock('@/api/money', () => ({ sendMoneyOperation: jest.fn() }));
jest.mock('@/api/invalidate', () => ({ invalidateAfter: async () => {} }));

const NOW = new Date('2026-12-30T10:00:00Z');
const sendMoney = jest.mocked(sendMoneyOperation);
const loadMe = jest.mocked(getMe);
const loadSavings = jest.mocked(getSavings);
const me = (balance_cents: number) => ({ id: 1, balance_cents }) as never;

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  resetMoneyState();
  mockStored.clear();
  mockParams = {};
  loadMe.mockReset().mockResolvedValue(me(124180));
  jest.mocked(getCategories).mockResolvedValue([
    { id: 2, name: 'Подарки', type: 'expense', icon: null, color: null },
    { id: 3, name: 'Зарплата', type: 'income', icon: null, color: null },
  ] as never);
  loadSavings.mockReset().mockResolvedValue({ balance_cents: 345000, updated_at: '' });
  sendMoney.mockReset().mockResolvedValue({ id: 5 });
});

afterEach(() => {
  jest.useRealTimers();
});

const show = async () => (await renderScreen(<NewOperationScreen />)).container;
const button = (container: TestInstance, start: string) =>
  byRole(container, 'button').find((node) =>
    String(node.props.accessibilityLabel).startsWith(start),
  );
const tap = async (container: TestInstance, ...labels: string[]) => {
  for (const label of labels) await press(button(container, label)!);
};
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const note = (container: TestInstance) =>
  container.queryAll((node) => node.props.placeholder === 'Заметка')[0];
const rows = (container: TestInstance) =>
  byRole(container, 'radio').map(({ props }) => [
    props.accessibilityLabel,
    props.accessibilityState?.checked === true,
  ]);
const pick = async (container: TestInstance, index: number) => {
  await press(byRole(container, 'radio')[index]);
  await wait(1000);
};
const isOpen = (container: TestInstance) => sees(container, 'Откуда списать');

test('две строки с остатком, выбран нынешний источник, клавиши суммы заперты', async () => {
  const container = await show();
  await tap(container, 'Мой баланс');
  await wait(0);
  expect(rows(container)).toEqual([
    ['Мой баланс, 1241 рубль 80 копеек, останется 1241 рубль 80 копеек', true],
    ['Общая копилка, 3450 рублей, останется 3450 рублей', false],
  ]);
  expect(sees(container, 'Трата из копилки не меняет ваш баланс.')).toBe(true);
  expect(button(container, '1')!.props.accessibilityState).toMatchObject({ disabled: true });
  await press(
    byRole(container, 'button').findLast((node) => node.props.accessibilityLabel === 'Закрыть')!,
  );
  await wait(1000);
  expect(isOpen(container)).toBe(false);
  expect(sees(container, 'Из копилки')).toBe(false);
});

test.each([
  ['150', 'Останется 1\u00A0091,80', 'Останется 3\u00A0300,00'],
  ['3450', 'Останется −2\u00A0208,20', 'Останется 0,00'],
  ['3600', 'Останется −2\u00A0358,20', 'Не хватает 150,00'],
])('сумма %s: «%s», «%s»', async (sum, personal, savings) => {
  const container = await show();
  await tap(container, ...sum, 'Мой баланс');
  await wait(0);
  expect(sees(container, personal)).toBe(true);
  expect(sees(container, savings)).toBe(true);
  // Нехватка выбору не мешает: сумму можно исправить потом.
  await pick(container, 1);
  expect(sees(container, 'Из копилки')).toBe(true);
});

test('ввод сохраняется в обе стороны, запросы разного вида', async () => {
  const container = await show();
  await tap(container, '1', '5', '0', 'Подарки', 'Сегодня', 'Вчера, 29');
  await wait(1000);
  await act(async () => note(container).props.onChangeText('Маме'));
  await tap(container, 'Мой баланс');
  await pick(container, 1);
  expect(isOpen(container)).toBe(false);
  expect(sees(container, 'Из копилки')).toBe(true);
  expect(byRole(container, 'tab')).toHaveLength(0);

  sendMoney.mockRejectedValueOnce(new ApiError(400, 'invalid_input'));
  await tap(container, 'Записать расход');
  await wait(0);
  const body = { amount_cents: 15000, category_id: 2, date: '2026-12-29', note: 'Маме' };
  expect(sendMoney.mock.calls[0][0]).toMatchObject({ kind: 'savingsSpend' });
  expect(sendMoney.mock.calls[0][0].body).toEqual(body);
  expect(sees(container, 'Не удалось записать. Проверьте данные')).toBe(true);

  // Отказ относился к копилке и при возврате к ней не всплывает.
  for (const [index, label] of [
    [0, 'Общая копилка'],
    [1, 'Мой баланс'],
    [0, 'Общая копилка'],
  ] as const) {
    await tap(container, label);
    await pick(container, index);
    expect(sees(container, 'Не удалось записать. Проверьте данные')).toBe(false);
  }
  expect(byRole(container, 'tab')).toHaveLength(2);
  await tap(container, 'Записать расход');
  await wait(0);
  expect(sendMoney.mock.calls[1][0]).toMatchObject({ kind: 'transaction' });
  expect(sendMoney.mock.calls[1][0].body).toEqual({ ...body, type: 'expense' });
});

test('нажатие на выбранную строку только закрывает панель', async () => {
  const container = await show();
  sendMoney.mockRejectedValueOnce(new ApiError(400, 'invalid_input'));
  await tap(container, '5', 'Подарки', 'Записать расход');
  await wait(0);
  await tap(container, 'Мой баланс');
  await pick(container, 0);
  expect(isOpen(container)).toBe(false);
  expect(sees(container, 'Не удалось записать. Проверьте данные')).toBe(true);
});

test('доход: строка баланса не нажимается', async () => {
  mockParams = { type: 'income' };
  const container = await show();
  expect(button(container, 'Мой баланс')).toBeUndefined();
  await press(byRole(container, 'tab')[0]);
  expect(button(container, 'Мой баланс')).toBeDefined();
});

describe('пока исход операции неизвестен, источник не сменить', () => {
  const pending: PendingOperation = {
    kind: 'savingsSpend',
    key: 'aaaaaaaa-0000-4000-8000-000000000001',
    profileId: 1,
    createdAt: NOW.getTime() - 60_000,
    body: { amount_cents: 500, category_id: 2, date: '2026-12-29' },
  };

  test('отправка, затем нет ответа', async () => {
    const reply = deferred<never>();
    sendMoney.mockReturnValueOnce(reply.promise);
    const container = await show();
    await tap(container, '5', 'Подарки', 'Записать расход');
    await wait(0);
    expect(button(container, 'Мой баланс')).toBeUndefined();
    await act(async () => reply.reject(new NoResponseError('network', null)));
    await wait(0);
    expect(button(container, 'Повторить')).toBeDefined();
    expect(button(container, 'Мой баланс')).toBeUndefined();
  });

  test('запись устарела', async () => {
    const old = { ...pending, createdAt: NOW.getTime() - 48 * 3_600_000 };
    mockStored.set(STORAGE_KEYS.pendingOperation, JSON.stringify(old));
    const container = await show();
    expect(sees(container, 'Из копилки')).toBe(true);
    expect(button(container, 'Общая копилка')).toBeUndefined();
  });
});

describe('остатки', () => {
  test('копилка перечитывается при каждом открытии', async () => {
    const container = await show();
    expect(loadSavings).not.toHaveBeenCalled();
    await tap(container, 'Мой баланс');
    await wait(0);
    expect(loadSavings).toHaveBeenCalledTimes(1);
    await pick(container, 0);
    loadSavings.mockResolvedValue({ balance_cents: 100, updated_at: '' });
    await tap(container, 'Мой баланс');
    await wait(0);
    expect(loadSavings).toHaveBeenCalledTimes(2);
    expect(sees(container, 'Останется 1,00')).toBe(true);
  });

  test('загрузка: вместо суммы скелет, строку можно выбрать', async () => {
    loadSavings.mockReturnValue(new Promise(() => {}));
    const container = await show();
    await tap(container, 'Мой баланс');
    await wait(0);
    expect(byRole(byRole(container, 'radio')[1], 'progressbar').length).toBeGreaterThan(0);
    expect(rows(container)[1]).toEqual(['Общая копилка', false]);
    await pick(container, 1);
    expect(sees(container, 'Из копилки')).toBe(true);
  });

  test('не загрузились: «Повторить» загружает, без суммы выбрать можно', async () => {
    loadSavings.mockRejectedValueOnce(new NoResponseError('network', null));
    const container = await show();
    await tap(container, 'Мой баланс');
    await wait(0);
    expect(sees(container, 'Не удалось загрузить')).toBe(true);
    expect(byRole(byRole(container, 'radio')[1], 'progressbar')).toHaveLength(0);
    expect(rows(container)[1]).toEqual(['Общая копилка', false]);
    await tap(container, 'Повторить');
    await wait(0);
    expect(sees(container, 'Не удалось загрузить')).toBe(false);
    expect(rows(container)[1][0]).toMatch(/3450 рублей/);
    expect(loadMe).toHaveBeenCalledTimes(1);
  });
});
