import { router } from 'expo-router';
import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { getMe } from '@/api/auth';
import { ApiError, NoResponseError } from '@/api/client';
import { invalidateAfter } from '@/api/invalidate';
import { sendMoneyOperation } from '@/api/money';
import { resetMoneyState } from '@/api/useMoneyMutation';
import OpeningBalanceScreen from '@/app/opening-balance';
import { pendingOperationKey } from '@/lib/storageKeys';
import { useFocusEffectMock as mockFocusEffect } from '@/test-utils/focus';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

let mockKeys = 0;
const mockStored = new Map<string, string>();
let mockStorageWorks = true;
const mockNavigation = { setOptions: jest.fn() };
jest.mock('expo-router', () => ({
  router: { canGoBack: () => true, back: jest.fn(), dismissTo: jest.fn(), replace: jest.fn() },
  useNavigation: () => mockNavigation,
  usePreventRemove: jest.fn(),
  useIsFocused: () => true,
  useFocusEffect: (effect: () => void) => mockFocusEffect(effect),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => `cccccccc-0000-4000-8000-00000000000${++mockKeys}`,
}));
jest.mock('@/lib/storage', () => ({
  getItem: async (key: string) => ({ ok: true, value: mockStored.get(key) ?? null }),
  setItem: async (key: string, value: string) =>
    mockStorageWorks && Boolean(mockStored.set(key, value)),
  removeItem: async (key: string) => mockStored.delete(key) || true,
}));
let mockReturn: () => void;
jest.mock('@/lib/pageReturn', () => ({
  onPageReturn: (listener: () => void) => {
    mockReturn = listener;
    return () => {};
  },
}));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: jest.fn() }) }));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('@/api/auth', () => ({ getMe: jest.fn() }));
jest.mock('@/api/money', () => ({ sendMoneyOperation: jest.fn() }));
jest.mock('@/api/invalidate', () => ({ invalidateAfter: jest.fn(async () => {}) }));

const NOW = new Date('2026-12-30T10:00:00Z').getTime();
const HOUR = 60 * 60 * 1000;
const sendMoney = jest.mocked(sendMoneyOperation);
const loadMe = jest.mocked(getMe);
const lost = () => new NoResponseError('network', null);

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  resetMoneyState();
  mockStored.clear();
  mockStorageWorks = true;
  mockKeys = 0;
  for (const spy of [router.back, router.dismissTo, router.replace]) jest.mocked(spy).mockClear();
  jest.mocked(invalidateAfter).mockClear();
  loadMe.mockReset().mockResolvedValue({ id: 1, balance_cents: 10000 } as never);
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
const next = (container: TestInstance) =>
  container.queryAll((node) => /станет/.test(String(node.props['aria-label']))).length > 0;

const ASK = 'Внести 1\u00A0500,00\u00A0BYN?';
const CONFIRM = 'Внести 1\u00A0500,00';
const NO_RESPONSE = 'Нет ответа. Повтор не внесёт деньги дважды.';

const show = () => renderScreen(<OpeningBalanceScreen />);
const fill = async () => {
  const view = await show();
  await tap(view.container, '1', '5', '0', '0');
  return view;
};
const lose = async () => {
  const view = await fill();
  await act(async () => note(view.container).props.onChangeText('Карта'));
  sendMoney.mockRejectedValueOnce(lost());
  await tap(view.container, 'Внести остаток', CONFIRM);
  await wait(0);
  return view;
};

test('без подтверждения ничего не уходит, ввод остаётся', async () => {
  const { container } = await show();
  expect(state(container, 'Введите сумму')).toMatchObject({ disabled: true });
  await tap(container, '1', '5', '0', '0');
  await act(async () => note(container).props.onChangeText('Карта'));
  expect(next(container)).toBe(true);

  const open = button(container, 'Внести остаток')!;
  await act(async () => {
    open.props.onClick({ nativeEvent: {} });
    open.props.onClick({ nativeEvent: {} });
  });
  expect(sees(container, ASK)).toBe(true);
  expect(sees(container, 'Проверьте сумму. Отменить или исправить остаток потом нельзя.')).toBe(
    true,
  );
  expect(state(container, '1')).toMatchObject({ disabled: true });

  await tap(container, 'Изменить сумму');
  expect(sees(container, ASK)).toBe(false);
  expect(sees(container, '1\u00A0500')).toBe(true);
  expect(note(container).props.value).toBe('Карта');
  expect(state(container, '1')).not.toMatchObject({ disabled: true });
  expect(sendMoney).not.toHaveBeenCalled();
});

test('двойное подтверждение отправляет один раз, после успеха форма закрывается', async () => {
  const { container } = await fill();
  await act(async () => note(container).props.onChangeText('  Карта '));
  await tap(container, 'Внести остаток');
  const reply = deferred<unknown>();
  sendMoney.mockReturnValueOnce(reply.promise as never);
  const confirm = button(container, CONFIRM)!;
  await act(async () => {
    confirm.props.onClick({ nativeEvent: {} });
    confirm.props.onClick({ nativeEvent: {} });
  });
  await wait(0);
  expect(sees(container, ASK)).toBe(false);
  expect(state(container, 'Внести остаток')).toMatchObject({ busy: true });
  for (const label of ['1', 'Закрыть']) {
    expect([label, state(container, label).disabled]).toEqual([label, true]);
  }
  expect(note(container).props.editable).toBe(false);
  expect(router.back).not.toHaveBeenCalled();

  await act(async () => reply.resolve({ id: 5 }));
  await wait(0);
  expect(sendMoney.mock.calls.map(([operation]) => operation)).toEqual([
    expect.objectContaining({
      kind: 'openingBalance',
      body: { amount_cents: 150000, note: 'Карта' },
    }),
  ]);
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(next(container)).toBe(false);
  expect(mockStored.size).toBe(0);
});

test('пустая заметка не передаётся, второе внесение идёт с новым ключом', async () => {
  for (let attempt = 0; attempt < 2; attempt++) {
    const view = await fill();
    await act(async () => note(view.container).props.onChangeText('   '));
    await tap(view.container, 'Внести остаток', CONFIRM);
    await wait(0);
    await view.rerender(null);
  }
  const [first, second] = sendMoney.mock.calls.map(([operation]) => operation);
  expect(first.body).toEqual({ amount_cents: 150000 });
  expect(second.body).toEqual(first.body);
  expect(second.key).not.toBe(first.key);
});

test('нет ответа: ввод заперт, «Повторить» сразу шлёт то же самое, выйти можно', async () => {
  const { container } = await lose();
  expect(sees(container, NO_RESPONSE)).toBe(true);
  expect(button(container, 'Внести остаток')).toBeUndefined();
  for (const label of ['1', 'Стереть']) {
    expect([label, state(container, label).disabled]).toEqual([label, true]);
  }
  expect(note(container).props).toMatchObject({ value: 'Карта', editable: false });
  expect(next(container)).toBe(false);

  await tap(container, 'Закрыть');
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(mockStored.size).toBe(1);

  await tap(container, 'Повторить');
  await wait(0);
  expect(sees(container, ASK)).toBe(false);
  expect(sendMoney).toHaveBeenCalledTimes(2);
  expect(sendMoney.mock.calls[1]).toEqual(sendMoney.mock.calls[0]);
  expect(mockStored.size).toBe(0);
});

test('после перезапуска форма показывает прежнее и повторяет его только по нажатию', async () => {
  const first = await lose();
  await first.rerender(null);
  resetMoneyState();
  const { container } = await show();
  expect(sees(container, '1\u00A0500,00')).toBe(true);
  expect(note(container).props.value).toBe('Карта');
  expect(sees(container, NO_RESPONSE)).toBe(true);
  expect(sendMoney).toHaveBeenCalledTimes(1);
  await tap(container, 'Повторить');
  await wait(0);
  expect(sendMoney.mock.calls[1]).toEqual(sendMoney.mock.calls[0]);
});

test('отказ сервера: ввод сохранён, правка убирает полосу', async () => {
  const { container } = await fill();
  sendMoney.mockRejectedValueOnce(new ApiError(400, 'validation_error'));
  await tap(container, 'Внести остаток', CONFIRM);
  await wait(0);
  const text = 'Не удалось внести остаток. Проверьте данные';
  expect(sees(container, text)).toBe(true);
  expect(sees(container, '1\u00A0500')).toBe(true);
  await tap(container, 'Стереть');
  expect(sees(container, text)).toBe(false);
});

const checksBalance = async (container: TestInstance, text: string) => {
  expect(sees(container, text)).toBe(true);
  expect(button(container, 'Повторить')).toBeUndefined();
  expect(state(container, 'Внести остаток')).toMatchObject({ disabled: true });
  expect(next(container)).toBe(false);
  jest.mocked(invalidateAfter).mockClear();
  await tap(container, 'Проверить баланс');
  await wait(0);
  expect(mockStored.size).toBe(0);
  expect(jest.mocked(invalidateAfter).mock.calls).toEqual([['openingBalance']]);
  expect(jest.mocked(router.dismissTo).mock.calls).toEqual([['/']]);
};

test('ключ уже занят: повтора нет, предлагает проверить баланс', async () => {
  const { container } = await lose();
  sendMoney.mockRejectedValueOnce(new ApiError(409, 'idempotency_conflict'));
  await tap(container, 'Повторить');
  await wait(0);
  await checksBalance(container, 'Вероятно, остаток внесён. Проверьте баланс');
  expect(sendMoney).toHaveBeenCalledTimes(2);
});

const put = (fields: object) =>
  mockStored.set(
    pendingOperationKey(1),
    JSON.stringify({
      kind: 'openingBalance',
      key: 'aaaaaaaa-0000-4000-8000-000000000001',
      profileId: 1,
      createdAt: NOW,
      body: { amount_cents: 150000 },
      ...fields,
    }),
  );

test('запись старше 47 часов: повтора нет, предлагает проверить баланс', async () => {
  put({ createdAt: NOW - 48 * HOUR });
  const { container } = await show();
  await checksBalance(container, 'Повторить уже нельзя. Проверьте баланс');
  expect(sendMoney).not.toHaveBeenCalled();
});

test('страница вернулась с незавершённым остатком: окно с другой суммой закрыто', async () => {
  const { container } = await fill();
  await tap(container, 'Внести остаток');
  expect(sees(container, ASK)).toBe(true);
  put({ body: { amount_cents: 7700 } });
  await act(async () => mockReturn());
  await wait(0);
  expect(sees(container, ASK)).toBe(false);
  expect(sees(container, '77,00') && sees(container, NO_RESPONSE)).toBe(true);
  expect(sendMoney).not.toHaveBeenCalled();
});

const spend = { amount_cents: 500, category_id: 2, date: '2026-12-29' };
test.each([
  ['расход', 'transaction', { ...spend, type: 'expense' }, 'расход', '/operation/new'],
  ['доход', 'transaction', { ...spend, type: 'income' }, 'доход', '/operation/new'],
  ['трата из копилки', 'savingsSpend', spend, 'расход', '/operation/new'],
  ['пополнение', 'savingsDeposit', { amount_cents: 500 }, 'пополнение', '/deposit'],
])('сначала %s: остаток не отправлен', async (_name, kind, body, word, path) => {
  const { container } = await fill();
  put({ kind, body });
  await tap(container, 'Внести остаток', CONFIRM);
  await wait(0);
  expect(sees(container, `Не отправлено. Сначала завершите ${word}`)).toBe(true);
  expect(sees(container, '1\u00A0500')).toBe(true);
  await tap(container, `Открыть ${word}`);
  expect(jest.mocked(router.replace).mock.calls).toEqual([[path]]);
  expect(sendMoney).not.toHaveBeenCalled();
});

test('запись не сохранилась: операция не отправлена', async () => {
  mockStorageWorks = false;
  const { container } = await fill();
  await tap(container, 'Внести остаток', CONFIRM);
  await wait(0);
  expect(sees(container, 'Операция не отправлена. Попробуйте ещё раз')).toBe(true);
  expect(sendMoney).not.toHaveBeenCalled();
});

test('профиль не загрузился: кнопка неактивна, загрузку можно повторить', async () => {
  loadMe.mockRejectedValue(new Error('нет сети'));
  const { container } = await fill();
  expect(state(container, 'Внести остаток')).toMatchObject({ disabled: true });
  loadMe.mockResolvedValue({ id: 1, balance_cents: 10000 } as never);
  await tap(container, 'Повторить');
  await wait(1000);
  expect(state(container, 'Внести остаток')).not.toMatchObject({ disabled: true });
});
