import { router, usePreventRemove } from 'expo-router';
import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { getMe, type Profile } from '@/api/auth';
import { ApiError, NoResponseError } from '@/api/client';
import { sendMoneyOperation } from '@/api/money';
import { getSavings } from '@/api/savings';
import { resetMoneyState } from '@/api/useMoneyMutation';
import DepositScreen from '@/app/deposit';
import type { PendingOperation } from '@/lib/pendingOperationStorage';
import { STORAGE_KEYS } from '@/lib/storageKeys';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

const mockShow = jest.fn();
const mockStored = new Map<string, string>();
const mockNavigation = { setOptions: jest.fn() };

jest.mock('expo-router', () => ({
  router: { canGoBack: () => true, back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() },
  useNavigation: () => mockNavigation,
  usePreventRemove: jest.fn(),
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => 'bbbbbbbb-0000-4000-8000-000000000001',
}));
jest.mock('@/lib/storage', () => ({
  getItem: async (key: string) => ({ ok: true, value: mockStored.get(key) ?? null }),
  setItem: async (key: string, value: string) => Boolean(mockStored.set(key, value)),
  removeItem: async (key: string) => mockStored.delete(key) || true,
}));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: mockShow }) }));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('@/api/auth', () => ({ getMe: jest.fn() }));
jest.mock('@/api/savings', () => ({ getSavings: jest.fn() }));
jest.mock('@/api/money', () => ({ sendMoneyOperation: jest.fn() }));
jest.mock('@/api/invalidate', () => ({ invalidateAfter: async () => {} }));

const NOW = new Date('2026-12-30T10:00:00Z');
const ME = { id: 1, name: 'Анна', color: '#8A3B5C', balance_cents: 124180 } as Profile;
const SAVINGS = { balance_cents: 345000, updated_at: '' };
const loadMe = jest.mocked(getMe);
const loadSavings = jest.mocked(getSavings);
const sendMoney = jest.mocked(sendMoneyOperation);

const operation: PendingOperation = {
  kind: 'savingsDeposit',
  key: 'aaaaaaaa-0000-4000-8000-000000000001',
  profileId: 1,
  createdAt: NOW.getTime() - 60_000,
  body: { amount_cents: 20000, note: 'С премии' },
};
const store = (value: PendingOperation) =>
  mockStored.set(STORAGE_KEYS.pendingOperation, JSON.stringify(value));

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  resetMoneyState();
  mockStored.clear();
  for (const mock of [mockShow, router.back, router.replace, router.dismissTo]) {
    jest.mocked(mock).mockClear();
  }
  loadMe.mockReset().mockResolvedValue(ME);
  loadSavings.mockReset().mockResolvedValue(SAVINGS);
  sendMoney.mockReset().mockResolvedValue({ id: 5 });
});

afterEach(() => {
  jest.useRealTimers();
});

const DEPOSIT = 'Пополнить копилку';
const REFUSED = 'Не удалось пополнить. Попробуйте ещё раз';
const NO_RESPONSE = 'Нет ответа. Повтор не спишет деньги дважды.';

const show = () => renderScreen(<DepositScreen />);
const has = (container: TestInstance, label: string) =>
  byRole(container, 'button').some((node) => node.props.accessibilityLabel === label);
const button = (container: TestInstance, label: string) => {
  const node = byRole(container, 'button').find((item) => item.props.accessibilityLabel === label);
  if (!node) throw new Error(`Нет кнопки «${label}»`);
  return node;
};
const isDisabled = (node: TestInstance) => node.props.accessibilityState?.disabled === true;
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const tap = async (container: TestInstance, ...labels: string[]) => {
  for (const label of labels) await press(button(container, label));
};
const note = (container: TestInstance) =>
  container.queryAll((node) => 'onChangeText' in node.props)[0];
const spoken = (container: TestInstance, label: string) =>
  container.queryAll((node) => String(node.props['aria-label']).startsWith(`${label}:`))[0].props[
    'aria-label'
  ];

async function filled() {
  const view = await show();
  await tap(view.container, '2', '0', '0');
  return view;
}

test('баланс и копилка меняются на одну сумму в разные стороны', async () => {
  const { container } = await show();
  expect(isDisabled(button(container, 'Введите сумму'))).toBe(true);
  await tap(container, '2', '0', '0');
  expect(spoken(container, 'Мой баланс')).toBe(
    'Мой баланс: было 1241 рубль 80 копеек, станет 1041 рубль 80 копеек',
  );
  expect(spoken(container, 'Копилка')).toBe('Копилка: было 3450 рублей, станет 3650 рублей');
  await tap(container, '0');
  expect(spoken(container, 'Мой баланс')).toMatch(/станет минус 758 рублей 20 копеек$/);
  expect(isDisabled(button(container, DEPOSIT))).toBe(false);
});

test.each([
  ['  С премии ', { amount_cents: 20000, note: 'С премии' }],
  ['   ', { amount_cents: 20000 }],
])('двойное нажатие с заметкой «%s»: одна отправка, экран закрыт', async (text, body) => {
  const slow = deferred<unknown>();
  sendMoney.mockReturnValue(slow.promise);
  const { container } = await filled();
  await act(async () => note(container).props.onChangeText(text));
  const submit = button(container, DEPOSIT);
  await act(async () => {
    submit.props.onClick({ nativeEvent: {} });
    submit.props.onClick({ nativeEvent: {} });
  });
  await wait(0);
  expect(sendMoney).toHaveBeenCalledTimes(1);
  expect(sendMoney.mock.calls[0][0]).toMatchObject({ kind: 'savingsDeposit' });
  expect(sendMoney.mock.calls[0][0].body).toEqual(body);

  for (const label of ['Закрыть', '1', 'Стереть']) {
    expect([label, isDisabled(button(container, label))]).toEqual([label, true]);
  }
  expect(note(container).props.editable).toBe(false);
  expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(true);

  await act(async () => slow.resolve({ id: 5 }));
  await wait(0);
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('отказ: текст, ввод на месте; правка суммы или заметки убирает текст', async () => {
  sendMoney.mockRejectedValue(new ApiError(400, 'validation_error'));
  const { container } = await filled();
  for (const edit of [
    () => tap(container, '1'),
    () => act(async () => note(container).props.onChangeText('А')),
  ]) {
    await tap(container, DEPOSIT);
    await wait(0);
    expect(sees(container, REFUSED)).toBe(true);
    expect(isDisabled(button(container, '1'))).toBe(false);
    await edit();
    expect(sees(container, REFUSED)).toBe(false);
  }
});

test('нет ответа: повтор с тем же ключом и телом, «станет» скрыто', async () => {
  sendMoney.mockRejectedValueOnce(new NoResponseError('network', null));
  const { container } = await filled();
  await tap(container, DEPOSIT);
  await wait(0);
  expect(sees(container, NO_RESPONSE)).toBe(true);
  expect(spoken(container, 'Копилка')).toBe('Копилка: 3450 рублей');
  await tap(container, 'Повторить');
  await wait(0);
  expect(sendMoney).toHaveBeenCalledTimes(2);
  expect(sendMoney.mock.calls[1][0]).toEqual(sendMoney.mock.calls[0][0]);
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('операцию завершила другая вкладка: «Повторить» не отпирает форму, вторая отправка невозможна', async () => {
  sendMoney.mockRejectedValue(new NoResponseError('network', null));
  const { container } = await filled();
  await tap(container, DEPOSIT);
  await wait(0);
  mockStored.clear();
  await tap(container, 'Повторить');
  await wait(0);
  expect(sees(container, 'Пополнение, вероятно, уже записано. Проверьте накопления')).toBe(true);
  for (const label of ['1', DEPOSIT]) expect(isDisabled(button(container, label))).toBe(true);
  await tap(container, DEPOSIT);
  await wait(0);
  expect(sendMoney).toHaveBeenCalledTimes(1);

  await tap(container, 'Открыть накопления');
  await wait(0);
  expect(jest.mocked(router.dismissTo).mock.calls).toEqual([['/savings']]);
  // Пока экран уезжает, прежняя сумма на месте, но записать её нельзя.
  for (const label of ['1', DEPOSIT]) expect(isDisabled(button(container, label))).toBe(true);
  expect(sendMoney).toHaveBeenCalledTimes(1);
});

test('после перезапуска сумма и заметка прежние, повтор отправляет ту же операцию', async () => {
  store(operation);
  const { container } = await show();
  expect(sees(container, '200,00')).toBe(true);
  expect(note(container).props.value).toBe('С премии');
  await tap(container, 'Повторить');
  await wait(0);
  expect(sendMoney.mock.calls).toEqual([[operation]]);
});

test('запись устарела: отправки нет, «Открыть накопления» её удаляет', async () => {
  store({ ...operation, createdAt: NOW.getTime() - 48 * 3_600_000 });
  const { container } = await show();
  expect(sees(container, 'Прошлое пополнение повторить уже нельзя. Проверьте накопления')).toBe(
    true,
  );
  await tap(container, 'Открыть накопления');
  await wait(0);
  expect(sendMoney).not.toHaveBeenCalled();
  expect(mockStored.size).toBe(0);
  expect(jest.mocked(router.dismissTo).mock.calls).toEqual([['/savings']]);
});

test('не завершён расход: пополнение не отправлено, «Открыть» ведёт к расходу', async () => {
  store({
    ...operation,
    kind: 'transaction',
    body: { amount_cents: 100, type: 'expense', category_id: 1, date: '2026-12-30' },
  });
  const { container } = await filled();
  await tap(container, DEPOSIT);
  await wait(0);
  expect(sees(container, 'Сначала завершите запись расхода. Это пополнение не отправлено.')).toBe(
    true,
  );
  expect(sendMoney).not.toHaveBeenCalled();
  await tap(container, 'Открыть');
  expect(jest.mocked(router.replace).mock.calls).toEqual([['/operation/new']]);
});

test('экран закрылся во время отправки: об отказе скажет сообщение снизу', async () => {
  const slow = deferred<unknown>();
  sendMoney.mockReturnValue(slow.promise);
  const { container, rerender } = await filled();
  await tap(container, DEPOSIT);
  await wait(0);
  await rerender(null);
  await act(async () => slow.reject(new ApiError(400, 'validation_error')));
  await wait(0);
  expect(mockShow.mock.calls).toEqual([[{ message: REFUSED, tone: 'error' }]]);
});

test('пока курсор в заметке, цифровой клавиатуры нет, кнопка на месте', async () => {
  const { container } = await filled();
  await act(async () => note(container).props.onFocus({ nativeEvent: {} }));
  expect(has(container, '1')).toBe(false);
  expect(has(container, DEPOSIT)).toBe(true);
  await act(async () => note(container).props.onBlur({ nativeEvent: {} }));
  expect(has(container, '1')).toBe(true);
});

test('копилка не загрузилась: пополнить можно, «Повторить» загружает', async () => {
  loadSavings.mockRejectedValueOnce(new Error('нет сети'));
  const { container } = await filled();
  expect(sees(container, 'Не удалось загрузить')).toBe(true);
  expect(byRole(container, 'progressbar')).toHaveLength(0);
  expect(isDisabled(button(container, DEPOSIT))).toBe(false);
  await tap(container, 'Повторить');
  await wait(0);
  expect(sees(container, 'Не удалось загрузить')).toBe(false);
  expect(spoken(container, 'Копилка')).toBe('Копилка: было 3450 рублей, станет 3650 рублей');
});

test('без профиля пополнить нельзя', async () => {
  loadMe.mockRejectedValue(new Error('нет сети'));
  const { container } = await filled();
  expect(isDisabled(button(container, DEPOSIT))).toBe(true);
  expect(sees(container, 'Не удалось загрузить')).toBe(true);
});
