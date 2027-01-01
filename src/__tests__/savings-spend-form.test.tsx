import { router } from 'expo-router';
import type { TestInstance } from 'test-renderer';

import { getCategories } from '@/api/categories';
import { ApiError, NoResponseError } from '@/api/client';
import { sendMoneyOperation } from '@/api/money';
import { getSavings, type Savings } from '@/api/savings';
import { resetMoneyState } from '@/api/useMoneyMutation';
import NewOperationScreen from '@/app/operation/new';
import { publishCreatedCategory } from '@/lib/createdCategory';
import type { PendingOperation } from '@/lib/pendingOperationStorage';
import { STORAGE_KEYS } from '@/lib/storageKeys';
import { returnToScreen, useFocusEffectMock as mockFocusEffect } from '@/test-utils/focus';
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
jest.mock('@/api/auth', () => ({ getMe: async () => ({ id: 1, balance_cents: 128450 }) }));
jest.mock('@/api/categories', () => ({ getCategories: jest.fn() }));
jest.mock('@/api/transactions', () => ({ getTransactions: async () => [] }));
jest.mock('@/api/savings', () => ({ getSavings: jest.fn() }));
jest.mock('@/api/money', () => ({ sendMoneyOperation: jest.fn() }));
jest.mock('@/api/invalidate', () => ({ invalidateAfter: async () => {} }));

const NOW = new Date('2026-12-30T10:00:00Z');
const sendMoney = jest.mocked(sendMoneyOperation);
const loadSavings = jest.mocked(getSavings);

const base = {
  key: 'aaaaaaaa-0000-4000-8000-000000000001',
  profileId: 1,
  createdAt: NOW.getTime() - 60_000,
};
const body = { amount_cents: 30000, category_id: 2, date: '2026-12-29' };
const SPEND: PendingOperation = { ...base, kind: 'savingsSpend', body };
const EXPENSE: PendingOperation = {
  ...base,
  kind: 'transaction',
  body: { ...body, type: 'expense' },
};
const store = (value: PendingOperation) =>
  mockStored.set(STORAGE_KEYS.pendingOperation, JSON.stringify(value));

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  resetMoneyState();
  mockStored.clear();
  mockParams = { source: 'savings' };
  jest.mocked(router.back).mockClear();
  jest.mocked(router.dismissTo).mockClear();
  jest.mocked(getCategories).mockResolvedValue([
    { id: 2, name: 'Ремонт', type: 'expense', icon: null, color: null },
    { id: 3, name: 'Зарплата', type: 'income', icon: null, color: null },
  ] as never);
  loadSavings.mockReset().mockResolvedValue({ balance_cents: 500000, updated_at: '' });
  sendMoney.mockReset().mockResolvedValue({ id: 5 });
});

afterEach(() => {
  jest.useRealTimers();
});

const show = async () => (await renderScreen(<NewOperationScreen />)).container;
const button = (container: TestInstance, label: string) =>
  byRole(container, 'button').find((node) => node.props.accessibilityLabel === label);
const tap = async (container: TestInstance, ...labels: string[]) => {
  for (const label of labels) await press(button(container, label)!);
};
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const isDisabled = (node?: TestInstance) => node?.props.accessibilityState?.disabled === true;
const line = (container: TestInstance, label: string) =>
  container
    .queryAll(() => true)
    .map(({ props }) => String(props['aria-label'] ?? props.accessibilityLabel))
    .filter((text) => text.startsWith(`${label}: `));
const isSavingsMode = (container: TestInstance) =>
  sees(container, 'Из копилки') &&
  byRole(container, 'tab').length === 0 &&
  line(container, 'Мой баланс').length === 0;

const RECORD = 'Записать расход';

test('режим копилки: её сумма, категории расходов, тело без типа', async () => {
  mockParams = { source: 'savings', type: 'income' };
  const container = await show();
  expect(isSavingsMode(container)).toBe(true);
  expect(sees(container, 'Зарплата')).toBe(false);
  await tap(container, '3', '0', '0', 'Ремонт');
  expect(line(container, 'Общая копилка')).toEqual([
    'Общая копилка: было 5000 рублей, станет 4700 рублей',
  ]);
  await tap(container, RECORD);
  await wait(0);
  expect(sendMoney.mock.calls[0][0]).toMatchObject({ kind: 'savingsSpend', profileId: 1 });
  expect(sendMoney.mock.calls[0][0].body).toEqual({
    amount_cents: 30000,
    category_id: 2,
    date: '2026-12-30',
  });
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('двойное нажатие: один запрос', async () => {
  const reply = deferred<unknown>();
  sendMoney.mockReturnValue(reply.promise as never);
  const container = await show();
  await tap(container, '5', 'Ремонт');
  const record = button(container, RECORD)!;
  await press(record);
  await press(record);
  await wait(0);
  expect(sendMoney).toHaveBeenCalledTimes(1);
  reply.resolve({ id: 5 });
  await wait(0);
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('отказ сервера: общий текст, ввод на месте', async () => {
  sendMoney.mockRejectedValueOnce(new ApiError(400, 'invalid_input'));
  const container = await show();
  await tap(container, '4', '9', '9', '9', 'Ремонт');
  expect(isDisabled(button(container, RECORD))).toBe(false);
  await tap(container, RECORD);
  await wait(0);
  expect(sees(container, 'Не удалось записать. Проверьте данные')).toBe(true);
  expect(sees(container, '4\u00A0999')).toBe(true);
  expect(isSavingsMode(container)).toBe(true);
  expect(router.back).not.toHaveBeenCalled();
});

test('копилка не загрузилась: записать можно, «Повторить» загружает её', async () => {
  loadSavings.mockRejectedValueOnce(new NoResponseError('network', null));
  const container = await show();
  await tap(container, '5', 'Ремонт');
  expect(sees(container, 'Не удалось загрузить')).toBe(true);
  expect(isDisabled(button(container, RECORD))).toBe(false);
  await tap(container, 'Повторить');
  await wait(0);
  expect(sees(container, 'Не удалось загрузить')).toBe(false);
  expect(line(container, 'Общая копилка')[0]).toMatch(/было 5000 рублей/);
});

test('созданная категория доходов в копилке не нужна', async () => {
  const container = await show();
  await tap(container, '5');
  publishCreatedCategory({ id: 3, type: 'income' });
  await returnToScreen();
  expect(button(container, 'Выберите категорию')).toBeDefined();
});

describe('незавершённая операция другого вида, чем в адресе', () => {
  test.each([
    ['трата из копилки', {}, SPEND, true],
    ['трата из копилки', { type: 'income' }, SPEND, true],
    ['расход', { source: 'savings' }, EXPENSE, false],
  ])('%s при адресе %j: её режим, её данные, новый запрос не уходит', async (...args) => {
    const [, params, pending, savingsMode] = args;
    mockParams = params;
    store(pending);
    const container = await show();
    expect(isSavingsMode(container)).toBe(savingsMode);
    expect(sees(container, '300,00')).toBe(true);
    expect(sees(container, 'Вчера')).toBe(true);
    expect(isDisabled(button(container, '1'))).toBe(true);
    for (const tab of byRole(container, 'tab')) await press(tab);
    expect(isSavingsMode(container)).toBe(savingsMode);
    expect(button(container, RECORD)).toBeUndefined();

    await tap(container, 'Повторить');
    await wait(0);
    expect(sendMoney.mock.calls.map(([sent]) => sent)).toEqual([pending]);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  test.each([
    [{}, SPEND, true],
    [{ source: 'savings' }, EXPENSE, false],
  ])('устарела, адрес %j: повтора нет, есть переход к операциям', async (...args) => {
    const [params, pending, savingsMode] = args;
    mockParams = params;
    store({ ...pending, createdAt: NOW.getTime() - 48 * 60 * 60 * 1000 });
    const container = await show();
    expect(isSavingsMode(container)).toBe(savingsMode);
    expect(button(container, 'Повторить')).toBeUndefined();
    await tap(container, 'Открыть операции');
    await wait(0);
    expect(mockStored.size).toBe(0);
    expect(jest.mocked(router.dismissTo).mock.calls).toEqual([
      [{ pathname: '/operations', params: { reveal: '2026-12-29' } }],
    ]);
    expect(isDisabled(button(container, '1'))).toBe(true);
  });

  test.each([
    [{}, SPEND, true],
    [{ source: 'savings' }, EXPENSE, false],
  ])('завершена в другой вкладке, адрес %j: форма заперта', async (...args) => {
    const [params, pending, savingsMode] = args;
    mockParams = params;
    store(pending);
    const container = await show();
    mockStored.clear();
    await tap(container, 'Повторить');
    await wait(0);
    expect(sendMoney).not.toHaveBeenCalled();
    expect(isSavingsMode(container)).toBe(savingsMode);
    expect(isDisabled(button(container, '1'))).toBe(true);
    expect(button(container, 'Повторить')).toBeUndefined();
    expect(button(container, 'Открыть операции')).toBeDefined();
  });

  test.each([
    [{}, SPEND, true],
    [{ source: 'savings' }, EXPENSE, false],
  ])('появилась в другой вкладке, адрес %j: форма показывает её', async (...args) => {
    const [params, pending, savingsMode] = args;
    mockParams = params;
    const container = await show();
    await tap(container, '5', 'Ремонт');
    store(pending);
    await tap(container, RECORD);
    await wait(0);
    expect(sendMoney).not.toHaveBeenCalled();
    expect(isSavingsMode(container)).toBe(savingsMode);
    expect(sees(container, '300,00')).toBe(true);
    await tap(container, 'Повторить');
    await wait(0);
    expect(sendMoney.mock.calls.map(([sent]) => sent)).toEqual([pending]);
  });
});

test('копилка ещё не пришла: форма работает', async () => {
  loadSavings.mockReturnValue(new Promise<Savings>(() => {}));
  const container = await show();
  expect(line(container, 'Общая копилка')).toEqual(['Общая копилка: загрузка']);
  await tap(container, '5', 'Ремонт');
  expect(isDisabled(button(container, RECORD))).toBe(false);
});
