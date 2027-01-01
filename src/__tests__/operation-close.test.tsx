import { router, usePreventRemove } from 'expo-router';
import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { getCategories } from '@/api/categories';
import { ApiError, NoResponseError } from '@/api/client';
import { invalidateAfter } from '@/api/invalidate';
import { sendMoneyOperation } from '@/api/money';
import { resetMoneyState } from '@/api/useMoneyMutation';
import { OperationForm } from '@/components/operation/OperationForm';
import { removeItem } from '@/lib/storage';
import { useFocusEffectMock as mockFocusEffect } from '@/test-utils/focus';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

let mockKeys = 0;
let mockStatus = 'signedIn';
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
  removeItem: jest.fn(),
}));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: jest.fn() }) }));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: mockStatus }) }));
jest.mock('@/api/auth', () => ({ getMe: async () => ({ id: 1, balance_cents: 128450 }) }));
jest.mock('@/api/categories', () => ({ getCategories: jest.fn() }));
jest.mock('@/api/transactions', () => ({ getTransactions: async () => [] }));
jest.mock('@/api/savings', () => ({ getSavings: async () => ({ balance_cents: 500000 }) }));
jest.mock('@/api/money', () => ({ sendMoneyOperation: jest.fn() }));
jest.mock('@/api/invalidate', () => ({ invalidateAfter: jest.fn(async () => {}) }));

const sendMoney = jest.mocked(sendMoneyOperation);
const lost = () => new NoResponseError('network', null);

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  resetMoneyState();
  mockStored.clear();
  mockKeys = 0;
  mockStatus = 'signedIn';
  for (const mock of [router.back, router.dismissTo, usePreventRemove, invalidateAfter]) {
    jest.mocked(mock).mockClear();
  }
  jest
    .mocked(removeItem)
    .mockReset()
    .mockImplementation(async (key) => mockStored.delete(key) || true);
  jest.mocked(getCategories).mockResolvedValue([
    { id: 2, name: 'Кафе', type: 'expense', icon: null, color: null },
    { id: 3, name: 'Зарплата', type: 'income', icon: null, color: null },
  ] as never);
  sendMoney.mockReset().mockResolvedValue({ id: 5 });
});

afterEach(() => {
  jest.useRealTimers();
});

const buttons = (container: TestInstance, label: string) =>
  byRole(container, 'button').filter((node) => node.props.accessibilityLabel === label);
/** Кнопки окна в дереве раньше кнопки формы с той же подписью. */
const tap = async (container: TestInstance, ...labels: string[]) => {
  for (const label of labels) await press(buttons(container, label)[0]);
};
const modal = (container: TestInstance) =>
  container.queryAll((node) => 'onRequestClose' in node.props)[0];
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const message = (name: string) =>
  `Сервер не ответил, поэтому результат неизвестен. Проверьте список, прежде чем вводить ${name} ещё раз. Повтор не спишет деньги дважды.`;
/** Навигатор не дал закрыть экран: так доходят «Назад» и жест. */
const blocked = () =>
  jest
    .mocked(usePreventRemove)
    .mock.calls.slice(-2)
    .filter(([on]) => on);
const goBack = () => act(async () => blocked()[0]?.[1]?.({ data: {} } as never));

const KINDS: [string, object, string, string, string, string][] = [
  ['расход', {}, 'Кафе', 'Записать расход', 'Расход мог записаться', 'расход'],
  ['доход', { type: 'income' }, 'Зарплата', 'Записать доход', 'Доход мог записаться', 'доход'],
  ['трата', { source: 'savings' }, 'Кафе', 'Записать расход', 'Расход мог записаться', 'расход'],
];

describe.each(KINDS)('%s: нет ответа', (_name, params, category, record, title, name) => {
  const lose = async () => {
    const view = await renderScreen(<OperationForm {...params} />);
    await tap(view.container, '5', category);
    sendMoney.mockRejectedValueOnce(lost());
    await tap(view.container, record);
    await wait(0);
    jest.mocked(invalidateAfter).mockClear();
    return view.container;
  };

  test('крестик и «Назад» открывают одно окно, Escape и фон закрывают его без отправки', async () => {
    const container = await lose();
    const scrim = () => container.queryAll((node) => node.props.testID === 'dialog-scrim')[0];
    for (const [ask, leave] of [
      [() => tap(container, 'Закрыть'), () => modal(container).props.onRequestClose()],
      [goBack, () => scrim().props.onResponderRelease()],
    ] as const) {
      await ask();
      expect(sees(container, title) && sees(container, message(name))).toBe(true);
      await act(async () => leave());
      expect(sees(container, title)).toBe(false);
    }
    // «Назад» браузера поверх окна убирает только окно.
    await goBack();
    await goBack();
    expect(sees(container, title)).toBe(false);
    expect(router.back).not.toHaveBeenCalled();
    expect(mockStored.size).toBe(1);
    expect(sendMoney).toHaveBeenCalledTimes(1);
  });

  test('«Повторить» в окне: окно закрыто, одна отправка с прежним ключом, форма закрылась', async () => {
    const container = await lose();
    await tap(container, 'Закрыть');
    const reply = deferred<unknown>();
    sendMoney.mockReturnValueOnce(reply.promise as never);
    const [repeat, inForm] = buttons(container, 'Повторить');
    await act(async () => {
      repeat.props.onClick({ nativeEvent: {} });
      repeat.props.onClick({ nativeEvent: {} });
      inForm.props.onClick({ nativeEvent: {} });
    });
    await wait(0);
    expect(sees(container, title)).toBe(false);
    expect(sendMoney).toHaveBeenCalledTimes(2);
    expect(sendMoney.mock.calls[1]).toEqual(sendMoney.mock.calls[0]);
    // Пока повтор идёт, экран не закрыть, и окна нет.
    await goBack();
    expect(sees(container, title)).toBe(false);

    await act(async () => reply.resolve({ id: 5 }));
    await wait(0);
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(blocked()).toHaveLength(0);
    expect(mockStored.size).toBe(0);
  });

  test('«Открыть операции»: запись удалена, список обновлён, переход один', async () => {
    const container = await lose();
    await tap(container, 'Закрыть');
    const open = buttons(container, 'Открыть операции')[0];
    jest.mocked(router.dismissTo).mockImplementation(() => {
      // Иначе переход сам открыл бы окно.
      expect(blocked()).toHaveLength(0);
    });
    await act(async () => {
      open.props.onClick({ nativeEvent: {} });
      open.props.onClick({ nativeEvent: {} });
    });
    await wait(0);
    expect(mockStored.size).toBe(0);
    expect(jest.mocked(invalidateAfter).mock.calls).toEqual([
      [params === KINDS[2][1] ? 'savingsSpend' : 'transaction'],
    ]);
    expect(jest.mocked(router.dismissTo).mock.calls).toEqual([
      [{ pathname: '/operations', params: { reveal: '2026-12-30' } }],
    ]);
    expect(sendMoney).toHaveBeenCalledTimes(1);
  });

  test('запись не удалилась: экран открыт, ошибка в окне, повтор ещё возможен', async () => {
    const container = await lose();
    await tap(container, 'Закрыть');
    jest.mocked(removeItem).mockResolvedValue(false);
    await tap(container, 'Открыть операции');
    await wait(0);
    expect(router.dismissTo).not.toHaveBeenCalled();
    expect(sees(container, 'Не удалось открыть. Попробуйте ещё раз')).toBe(true);
    expect(mockStored.size).toBe(1);
    await tap(container, 'Повторить');
    await wait(0);
    expect(sendMoney.mock.calls[1]).toEqual(sendMoney.mock.calls[0]);
  });

  test('повторять нельзя: окна нет, запись остаётся', async () => {
    const container = await lose();
    sendMoney.mockRejectedValueOnce(new ApiError(409, 'idempotency_conflict'));
    await tap(container, 'Повторить');
    await wait(0);
    expect(blocked()).toHaveLength(0);
    await tap(container, 'Закрыть');
    expect(sees(container, title)).toBe(false);
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(mockStored.size).toBe(1);
  });
});

test('до отправки и после отказа форма закрывается без вопроса', async () => {
  const { container } = await renderScreen(<OperationForm />);
  await tap(container, '5', 'Кафе');
  expect(blocked()).toHaveLength(0);
  await tap(container, 'Закрыть');
  sendMoney.mockRejectedValueOnce(new ApiError(400, 'invalid_input'));
  await tap(container, 'Записать расход');
  await wait(0);
  expect(blocked()).toHaveLength(0);
  await tap(container, 'Закрыть');
  expect(router.back).toHaveBeenCalledTimes(2);
  expect(sees(container, 'Расход мог записаться')).toBe(false);
});

test('сеанс закончился: закрытие не заблокировано', async () => {
  const { container, rerender } = await renderScreen(<OperationForm />);
  await tap(container, '5', 'Кафе');
  sendMoney.mockRejectedValueOnce(new ApiError(401, 'unauthorized'));
  await tap(container, 'Записать расход');
  await wait(0);
  mockStatus = 'signedOut';
  await rerender(<OperationForm />);
  expect(blocked()).toHaveLength(0);
  expect(mockStored.size).toBe(1);
});
