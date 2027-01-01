import { router, usePreventRemove } from 'expo-router';
import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { getMe, type Profile } from '@/api/auth';
import { ApiError, NoResponseError } from '@/api/client';
import { getGoals, type Goal } from '@/api/goals';
import { queryKeys } from '@/api/keys';
import { sendMoneyOperation } from '@/api/money';
import { getSavings } from '@/api/savings';
import { resetMoneyState } from '@/api/useMoneyMutation';
import DepositScreen from '@/app/deposit';
import type { PendingOperation } from '@/lib/pendingOperationStorage';
import { STORAGE_KEYS } from '@/lib/storageKeys';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

const mockShow = jest.fn();
let mockParams: { goalId?: string; amount?: string } = {};
let mockKeys = 0;
const mockStored = new Map<string, string>();
const mockNavigation = { setOptions: jest.fn() };

jest.mock('expo-router', () => ({
  router: { canGoBack: () => true, back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() },
  useLocalSearchParams: () => mockParams,
  useNavigation: () => mockNavigation,
  usePreventRemove: jest.fn(),
  useIsFocused: () => true,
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
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: mockShow }) }));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('@/api/auth', () => ({ getMe: jest.fn() }));
jest.mock('@/api/goals', () => ({ getGoals: jest.fn() }));
jest.mock('@/api/savings', () => ({ getSavings: jest.fn() }));
jest.mock('@/api/money', () => ({ sendMoneyOperation: jest.fn() }));
jest.mock('@/api/invalidate', () => ({ invalidateAfter: async () => {} }));

const NOW = new Date('2026-12-30T10:00:00Z');
const ME = { id: 1, name: 'Анна', color: '#8A3B5C', balance_cents: 124180 } as Profile;
const SAVINGS = { balance_cents: 345000, updated_at: '' };
const goal = (id: number, name: string, current_cents: number, status = 'active') =>
  ({ id, name, current_cents, target_cents: 300000, status }) as Goal;
const GOALS = [
  goal(7, 'Ноутбук', 124000),
  goal(8, 'Отпуск', 230000),
  goal(9, 'Старая', 0, 'archived'),
];
const loadMe = jest.mocked(getMe);
const loadSavings = jest.mocked(getSavings);
const loadGoals = jest.mocked(getGoals);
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
  loadGoals.mockReset().mockResolvedValue(GOALS);
  mockParams = {};
  mockKeys = 0;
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
  // Форма пишет два вида операций, и каждый запирает экран сам.
  const blocks = jest.mocked(usePreventRemove).mock.calls.slice(-2);
  expect(blocks.some(([blocked]) => blocked)).toBe(true);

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
  expect(sees(container, 'Вероятно, запись прошла. Проверьте накопления')).toBe(true);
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

test('запись устарела: отправки нет, «Открыть» её удаляет', async () => {
  store({ ...operation, createdAt: NOW.getTime() - 48 * 3_600_000 });
  const { container } = await show();
  expect(sees(container, 'Повторить уже нельзя. Проверьте накопления')).toBe(true);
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
  expect(sees(container, 'Не отправлено. Сначала завершите расход')).toBe(true);
  expect(sendMoney).not.toHaveBeenCalled();
  await tap(container, 'Открыть расход');
  expect(jest.mocked(router.replace).mock.calls).toEqual([['/operation/new']]);
});

test('пополнено после закрытия экрана: сообщение всё равно есть', async () => {
  const slow = deferred<unknown>();
  sendMoney.mockReturnValue(slow.promise);
  const { container, rerender } = await filled();
  await tap(container, DEPOSIT);
  await wait(0);
  await rerender(null);
  await act(async () => slow.resolve({ id: 5, amount_cents: 20000 }));
  await wait(0);
  expect(mockShow.mock.calls).toEqual([
    [expect.objectContaining({ message: 'В копилку: 200,00', actionLabel: 'Отменить' })],
  ]);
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

describe('цель', () => {
  const TO_GOAL = 'Пополнить цель';
  const CLOSED = 'Цель уже закрыта';
  const DELETED = 'Цель удалена';
  const isSelected = (container: TestInstance, label: string) =>
    button(container, label).props.accessibilityState?.selected === true;
  const layers = (container: TestInstance) =>
    container
      .queryAll((node) => /: /.test(String(node.props['aria-label'])))
      .map((node) => node.props['aria-label']);
  const openGoal = async (params = { goalId: '7', amount: '20000' }) => {
    mockParams = params;
    return show();
  };

  test('чипы: копилка и активные цели, выбор меняет слой и кнопку, сумма и заметка на месте', async () => {
    const { container } = await filled();
    await act(async () => note(container).props.onChangeText('С премии'));
    expect(
      ['Копилка', 'Ноутбук', 'Отпуск', 'Старая'].map((label) => has(container, label)),
    ).toEqual([true, true, true, false]);
    expect(isSelected(container, 'Копилка')).toBe(true);
    await tap(container, 'Ноутбук');
    expect(isSelected(container, 'Копилка')).toBe(false);
    expect(isSelected(container, 'Ноутбук')).toBe(true);
    expect(layers(container)).toEqual([
      'Мой баланс: было 1241 рубль 80 копеек, станет 1041 рубль 80 копеек',
      'Ноутбук: было 1240 рублей, станет 1440 рублей',
    ]);
    expect(isDisabled(button(container, TO_GOAL))).toBe(false);
    await tap(container, 'Копилка');
    expect(layers(container)[1]).toMatch(/^Копилка: было 3450 рублей/);
    expect(has(container, DEPOSIT)).toBe(true);
    expect(note(container).props.value).toBe('С премии');
  });

  test('цель и сумма из адреса; двойное нажатие: одна отправка в эту цель', async () => {
    const { container } = await openGoal();
    expect(isSelected(container, 'Ноутбук') && sees(container, '200,00')).toBe(true);
    await act(async () => note(container).props.onChangeText(' С премии '));
    const slow = deferred<unknown>();
    sendMoney.mockReturnValue(slow.promise);
    const submit = button(container, TO_GOAL);
    await act(async () => {
      submit.props.onClick({ nativeEvent: {} });
      submit.props.onClick({ nativeEvent: {} });
    });
    await wait(0);
    for (const label of ['Копилка', 'Ноутбук', '1', 'Закрыть']) {
      expect([label, isDisabled(button(container, label))]).toEqual([label, true]);
    }
    // Ввод тот же, и его вид не меняется.
    expect(note(container).props.value).toBe(' С премии ');
    await act(async () => slow.resolve({ id: 5 }));
    await wait(0);
    expect(sendMoney.mock.calls).toEqual([
      [
        {
          kind: 'goalDeposit',
          goalId: 7,
          key: 'bbbbbbbb-0000-4000-8000-000000000001',
          profileId: 1,
          createdAt: expect.any(Number),
          body: { amount_cents: 20000, note: 'С премии' },
        },
      ],
    ]);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  test('смена получателя убирает отказ', async () => {
    sendMoney.mockRejectedValue(new ApiError(400, 'validation_error'));
    const { container } = await openGoal();
    await tap(container, TO_GOAL);
    await wait(0);
    expect(sees(container, REFUSED)).toBe(true);
    await tap(container, 'Отпуск');
    expect(sees(container, REFUSED)).toBe(false);
  });

  test.each([
    ['закрыта', new ApiError(409, 'conflict'), CLOSED],
    ['удалена', new ApiError(404, 'not_found'), DELETED],
  ])(
    'сервер ответил, что цель %s: до нового выбора отправить нельзя',
    async (_name, error, text) => {
      const { container, client } = await openGoal();
      sendMoney.mockRejectedValueOnce(error);
      await tap(container, TO_GOAL);
      await wait(0);
      expect(sees(container, text) && sees(container, '200,00')).toBe(true);
      expect(isSelected(container, 'Ноутбук') || isSelected(container, 'Копилка')).toBe(false);
      expect(layers(container)).toHaveLength(1);

      loadGoals.mockResolvedValue(GOALS.slice(1));
      await act(async () => client.refetchQueries({ queryKey: queryKeys.goals.list }));
      await wait(0);
      expect(has(container, 'Ноутбук')).toBe(false);
      // Правка суммы цель не выбирает.
      await tap(container, 'Стереть', 'Стереть', 'Стереть');
      expect(sees(container, text)).toBe(true);
      expect(isDisabled(button(container, TO_GOAL))).toBe(true);
      await tap(container, TO_GOAL);
      expect(sendMoney).toHaveBeenCalledTimes(1);

      await tap(container, 'Отпуск');
      expect(sees(container, text)).toBe(false);
      await tap(container, TO_GOAL);
      await wait(0);
      const [[first], [second]] = sendMoney.mock.calls;
      expect(second).toMatchObject({ goalId: 8, body: { amount_cents: 20000 } });
      expect(second.key).not.toBe(first.key);
    },
  );

  test.each([
    ['закрыта', '9', CLOSED],
    ['удалена', '5', DELETED],
  ])('цель из адреса %s: получателя нет, сумма на месте', async (_name, goalId, text) => {
    const { container } = await openGoal({ goalId, amount: '5000' });
    expect(sees(container, text) && sees(container, '50,00')).toBe(true);
    expect(isSelected(container, 'Копилка')).toBe(false);
    expect(isDisabled(button(container, TO_GOAL))).toBe(true);
  });

  test('выбранную цель закрыли, пока форма открыта', async () => {
    const { container, client } = await openGoal();
    await act(async () =>
      client.setQueryData(queryKeys.goals.list, [goal(7, 'Ноутбук', 0, 'archived'), GOALS[1]]),
    );
    await wait(0);
    expect(sees(container, CLOSED) && !has(container, 'Ноутбук')).toBe(true);
  });

  test('новой цели в прежнем списке ещё нет: форма ждёт свежий, а без него предлагает повторить', async () => {
    const { container, client } = await openGoal({ goalId: '8', amount: '5000' });
    const slow = deferred<Goal[]>();
    loadGoals.mockReturnValueOnce(slow.promise);
    await act(async () => {
      void client.refetchQueries({ queryKey: queryKeys.goals.list });
      client.setQueryData(queryKeys.goals.list, GOALS.slice(0, 1));
    });
    await wait(0);
    expect(sees(container, DELETED)).toBe(false);
    expect(isDisabled(button(container, TO_GOAL))).toBe(true);
    await act(async () => slow.reject(new Error('нет сети')));
    await wait(0);
    expect(sees(container, DELETED)).toBe(false);
    await tap(container, 'Повторить');
    await wait(0);
    expect(isDisabled(button(container, TO_GOAL))).toBe(false);
  });

  test('целей нет: только копилка', async () => {
    loadGoals.mockResolvedValue([]);
    const { container } = await filled();
    expect(has(container, 'Копилка') && !has(container, 'Ноутбук')).toBe(true);
    expect(isDisabled(button(container, DEPOSIT))).toBe(false);
  });

  test('цели грузятся: копилка доступна, с целью из адреса кнопка ждёт', async () => {
    const slow = deferred<Goal[]>();
    loadGoals.mockReturnValue(slow.promise);
    const { container } = await openGoal();
    expect(layers(container)[1]).toBe('Цель: загрузка');
    expect(isDisabled(button(container, TO_GOAL))).toBe(true);
    await tap(container, 'Копилка');
    expect(isDisabled(button(container, DEPOSIT))).toBe(false);
  });

  test('цели не загрузились: копилка работает, «Повторить» загружает', async () => {
    loadGoals.mockRejectedValueOnce(new Error('нет сети'));
    const { container } = await openGoal();
    expect(sees(container, 'Не удалось загрузить')).toBe(true);
    expect(isDisabled(button(container, TO_GOAL))).toBe(true);
    await tap(container, 'Копилка');
    expect(isDisabled(button(container, DEPOSIT))).toBe(false);
    await tap(container, 'Повторить');
    await wait(0);
    expect(has(container, 'Ноутбук')).toBe(true);
  });

  test('сумму больше цели и больше баланса отправить можно', async () => {
    const { container } = await openGoal({ goalId: '7', amount: '99999999999' });
    expect(isDisabled(button(container, TO_GOAL))).toBe(false);
  });

  test('незавершённое пополнение важнее адреса: цель, сумма и заметка из него', async () => {
    const goalOperation: PendingOperation = {
      ...operation,
      kind: 'goalDeposit',
      goalId: 8,
      body: { amount_cents: 7000, note: 'С премии' },
    };
    store(goalOperation);
    const { container } = await openGoal();
    expect(isSelected(container, 'Отпуск') && sees(container, '70,00')).toBe(true);
    expect(note(container).props.value).toBe('С премии');
    expect(layers(container)).toEqual(['Мой баланс: 1241 рубль 80 копеек', 'Отпуск: 2300 рублей']);
    for (const label of ['Ноутбук', 'Копилка', '1']) {
      expect([label, isDisabled(button(container, label))]).toEqual([label, true]);
    }
    await tap(container, 'Повторить');
    await wait(0);
    expect(sendMoney.mock.calls).toEqual([[goalOperation]]);
  });

  test('цель незавершённого пополнения уже закрыта: получатель прежний, повтор идёт в неё', async () => {
    const goalOperation: PendingOperation = { ...operation, kind: 'goalDeposit', goalId: 9 };
    store(goalOperation);
    const { container } = await show();
    expect(sees(container, CLOSED)).toBe(false);
    expect(sees(container, 'Старая') && sees(container, NO_RESPONSE)).toBe(true);
    sendMoney.mockRejectedValueOnce(new ApiError(409, 'conflict'));
    await tap(container, 'Повторить');
    await wait(0);
    expect(sendMoney.mock.calls).toEqual([[goalOperation]]);
    expect(sees(container, CLOSED)).toBe(true);
    expect(isSelected(container, 'Копилка')).toBe(false);
  });

  test('не завершено пополнение копилки из другой вкладки: в цель ничего не ушло, форма показывает его', async () => {
    const { container } = await openGoal();
    store(operation);
    await tap(container, TO_GOAL);
    await wait(0);
    expect(sendMoney).not.toHaveBeenCalled();
    expect(isSelected(container, 'Копилка') && sees(container, NO_RESPONSE)).toBe(true);
  });
});
