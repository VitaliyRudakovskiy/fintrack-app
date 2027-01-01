import { router, usePreventRemove } from 'expo-router';
import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { getMe, type Profile } from '@/api/auth';
import { getCategories, type Category } from '@/api/categories';
import { ApiError, NoResponseError } from '@/api/client';
import { renewSession } from '@/api/currentSession';
import { sendMoneyOperation } from '@/api/money';
import { resetMoneyState } from '@/api/useMoneyMutation';
import NewOperationScreen from '@/app/operation/new';
import type { PendingOperation } from '@/lib/pendingOperationStorage';
import { STORAGE_KEYS } from '@/lib/storageKeys';
import { useFocusEffectMock as mockFocusEffect } from '@/test-utils/focus';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

let mockParams: { source?: string; type?: string };
const mockShow = jest.fn();
const mockStored = new Map<string, string>();
const mockSetOptions = jest.fn();
const mockNavigation = { setOptions: mockSetOptions };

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
jest.mock('@/api/categories', () => ({ getCategories: jest.fn() }));
jest.mock('@/api/transactions', () => ({ getTransactions: async () => [] }));
jest.mock('@/api/money', () => ({ sendMoneyOperation: jest.fn() }));
jest.mock('@/api/invalidate', () => ({ invalidateAfter: async () => {} }));

const ME = { id: 1, name: 'Анна', color: '#8A3B5C', balance_cents: 128450 } as Profile;
const CATEGORIES = Array.from({ length: 9 }, (_, index) => ({
  id: index + 1,
  name: `Категория ${index + 1}`,
  type: 'expense',
  icon: 'coffee',
  color: '#A4541A',
})) as Category[];
const INCOME = [
  { ...CATEGORIES[0], id: 20, name: 'Зарплата', type: 'income' },
  { ...CATEGORIES[0], id: 21, name: 'Подработка', type: 'income' },
] as Category[];
// 31 декабря 22:30 UTC: в Минске уже 1 января.
const NOW = new Date('2026-12-31T22:30:00Z');

const loadMe = jest.mocked(getMe);
const loadCategories = jest.mocked(getCategories);
const sendMoney = jest.mocked(sendMoneyOperation);

const operation: PendingOperation = {
  kind: 'transaction',
  key: 'aaaaaaaa-0000-4000-8000-000000000001',
  profileId: 1,
  createdAt: NOW.getTime() - 60_000,
  body: { amount_cents: 4270, type: 'expense', category_id: 9, date: '2026-12-31' },
};
const store = (value: PendingOperation) =>
  mockStored.set(STORAGE_KEYS.pendingOperation, JSON.stringify(value));

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  resetMoneyState();
  mockStored.clear();
  mockParams = {};
  for (const mock of [mockShow, mockSetOptions, router.back, router.replace, router.dismissTo]) {
    jest.mocked(mock).mockClear();
  }
  loadMe.mockReset().mockResolvedValue(ME);
  loadCategories.mockReset().mockResolvedValue(CATEGORIES);
  sendMoney.mockReset().mockResolvedValue({ id: 5 });
});

afterEach(() => {
  jest.useRealTimers();
});

const show = () => renderScreen(<NewOperationScreen />);
const button = (container: TestInstance, label: string) => {
  const node = byRole(container, 'button').find((item) => item.props.accessibilityLabel === label);
  if (!node) throw new Error(`Нет кнопки «${label}»`);
  return node;
};
const hasButton = (container: TestInstance, label: string) =>
  byRole(container, 'button').some((item) => item.props.accessibilityLabel === label);
const isDisabled = (node: TestInstance) => node.props.accessibilityState?.disabled === true;
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const tap = async (container: TestInstance, ...labels: string[]) => {
  for (const label of labels) await press(button(container, label));
};
const type = (container: TestInstance) => tap(container, '4', '2', 'Запятая', '7');
const spoken = (container: TestInstance) =>
  container
    .queryAll(() => true)
    .map(({ props }) => String(props['aria-label'] ?? props.accessibilityLabel))
    .find((label) => label.startsWith('Мой баланс'));

const chosen = (container: TestInstance, label: string) =>
  button(container, label).props.accessibilityState?.selected === true;
const switchTo = (container: TestInstance, label: string) => {
  const index = ['Расход', 'Доход'].indexOf(label);
  return press(byRole(container, 'tab')[index]);
};

const RECORD = 'Записать расход';
const REFUSED = 'Не удалось записать. Проверьте данные';
const NO_RESPONSE = 'Нет ответа. Повтор не спишет деньги дважды.';

async function filled() {
  const view = await show();
  await type(view.container);
  await tap(view.container, 'Категория 2');
  return view;
}

test('подпись и доступность кнопки: сумма, категория, баланс', async () => {
  const slowMe = deferred<Profile>();
  loadMe.mockReturnValue(slowMe.promise);
  const { container } = await show();
  expect(isDisabled(button(container, 'Введите сумму'))).toBe(true);
  await tap(container, '4');
  expect(isDisabled(button(container, 'Выберите категорию'))).toBe(true);
  await tap(container, 'Категория 1');
  // Без профиля неизвестно, с чьего баланса списать.
  expect(isDisabled(button(container, RECORD))).toBe(true);
  await act(async () => slowMe.resolve(ME));
  await wait(0);
  expect(isDisabled(button(container, RECORD))).toBe(false);
  await tap(container, 'Стереть');
  expect(isDisabled(button(container, 'Введите сумму'))).toBe(true);
});

test('семь категорий и «Все»', async () => {
  const { container } = await show();
  const tiles = byRole(container, 'button')
    .map((node) => node.props.accessibilityLabel)
    .filter((label) => /^(Категория|Все)/.test(label));
  expect(tiles).toEqual([...CATEGORIES.slice(0, 7).map(({ name }) => name), 'Все']);
});

test('«станет» считается в копейках, расход больше баланса уводит в минус', async () => {
  const { container } = await filled();
  expect(spoken(container)).toBe(
    'Мой баланс: было 1284 рубля 50 копеек, станет 1241 рубль 80 копеек',
  );
  await tap(container, 'Стереть', 'Стереть', '9', '9');
  expect(spoken(container)).toMatch(/станет минус 3014 рублей 50 копеек$/);
  expect(isDisabled(button(container, RECORD))).toBe(false);
});

test('двойное нажатие: одна отправка, дата по Минску, ввод заперт, экран закрыт один раз', async () => {
  const slow = deferred<unknown>();
  sendMoney.mockReturnValue(slow.promise);
  const { container } = await filled();
  const record = button(container, RECORD);
  await act(async () => {
    record.props.onClick({ nativeEvent: {} });
    record.props.onClick({ nativeEvent: {} });
  });
  await wait(0);
  expect(sendMoney).toHaveBeenCalledTimes(1);
  expect(sendMoney.mock.calls[0][0].body).toEqual({
    amount_cents: 4270,
    type: 'expense',
    category_id: 2,
    date: '2027-01-01',
  });

  for (const label of ['Закрыть', '1', 'Стереть', 'Категория 3', 'Все']) {
    expect([label, isDisabled(button(container, label))]).toEqual([label, true]);
  }
  await switchTo(container, 'Доход');
  expect(chosen(container, 'Категория 2')).toBe(true);
  expect(button(container, RECORD).props.accessibilityState).toMatchObject({ busy: true });
  // Форма держит два вида операций, и закрытие блокирует любой из них.
  expect(
    jest
      .mocked(usePreventRemove)
      .mock.calls.slice(-2)
      .some(([blocked]) => blocked),
  ).toBe(true);
  expect(mockSetOptions).toHaveBeenLastCalledWith({ gestureEnabled: false });
  expect(router.back).not.toHaveBeenCalled();

  await act(async () => slow.resolve({ id: 5 }));
  await wait(0);
  expect(router.back).toHaveBeenCalledTimes(1);
  // Пока экран уезжает, ещё раз записать нельзя.
  expect(isDisabled(button(container, '1'))).toBe(true);
  expect(button(container, RECORD).props.accessibilityState).toMatchObject({ busy: true });
  expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(false);
  expect(spoken(container)).not.toMatch(/станет/);
});

test('отказ: текст, ввод на месте, категории перечитаны; правка убирает текст', async () => {
  sendMoney.mockRejectedValue(new ApiError(400, 'invalid_input'));
  const { container } = await filled();
  loadCategories.mockClear();
  await tap(container, RECORD);
  await wait(0);
  expect(sees(container, REFUSED)).toBe(true);
  expect(spoken(container)).toMatch(/станет 1241 рубль 80 копеек$/);
  expect(loadCategories).toHaveBeenCalledTimes(1);
  expect(router.back).not.toHaveBeenCalled();

  await tap(container, 'Категория 3');
  expect(sees(container, REFUSED)).toBe(false);
  await tap(container, RECORD);
  await wait(0);
  expect(sees(container, REFUSED)).toBe(true);
  await tap(container, 'Стереть');
  expect(sees(container, REFUSED)).toBe(false);
});

test('категорию удалили: после отказа нужно выбрать другую', async () => {
  sendMoney.mockRejectedValue(new ApiError(400, 'invalid_input'));
  const { container } = await filled();
  loadCategories.mockResolvedValue(CATEGORIES.filter(({ id }) => id !== 2));
  await tap(container, RECORD);
  await wait(0);
  expect(isDisabled(button(container, 'Выберите категорию'))).toBe(true);
});

test('нет ответа: ввод заперт, крестик работает, повтор уходит с тем же ключом', async () => {
  sendMoney.mockRejectedValueOnce(new NoResponseError('network', null));
  const { container } = await filled();
  await tap(container, RECORD);
  await wait(0);
  expect(sees(container, NO_RESPONSE)).toBe(true);
  expect(hasButton(container, RECORD)).toBe(false);
  expect(isDisabled(button(container, '1'))).toBe(true);
  expect(isDisabled(button(container, 'Закрыть'))).toBe(false);
  // Баланс могли перечитать уже после записи расхода.
  expect(spoken(container)).toBe('Мой баланс: 1284 рубля 50 копеек');

  const slow = deferred<unknown>();
  sendMoney.mockReturnValue(slow.promise);
  await tap(container, 'Повторить');
  await wait(0);
  expect(spoken(container)).not.toMatch(/станет/);
  await act(async () => slow.resolve({ id: 5 }));
  await wait(0);
  expect(sendMoney).toHaveBeenCalledTimes(2);
  expect(sendMoney.mock.calls[1][0]).toEqual(sendMoney.mock.calls[0][0]);
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('операцию завершила другая вкладка: «Повторить» не отпирает форму, вторая отправка невозможна', async () => {
  sendMoney.mockRejectedValue(new NoResponseError('network', null));
  const { container } = await filled();
  await tap(container, RECORD);
  await wait(0);
  mockStored.clear();
  await tap(container, 'Повторить');
  await wait(0);
  expect(sees(container, 'Вероятно, запись прошла. Проверьте операции')).toBe(true);
  for (const label of ['1', RECORD]) expect(isDisabled(button(container, label))).toBe(true);
  await tap(container, RECORD);
  await wait(0);
  expect(sendMoney).toHaveBeenCalledTimes(1);

  await tap(container, 'Открыть операции');
  await wait(0);
  expect(jest.mocked(router.dismissTo).mock.calls).toEqual([
    [{ pathname: '/operations', params: { reveal: '2027-01-01' } }],
  ]);
  // Пока экран уезжает, прежняя сумма на месте, но записать её нельзя.
  for (const label of ['1', RECORD]) expect(isDisabled(button(container, label))).toBe(true);
  expect(sendMoney).toHaveBeenCalledTimes(1);
});

test('после перезапуска форма заполнена прежней операцией, повтор отправляет её же', async () => {
  store(operation);
  const { container } = await show();
  expect(sees(container, '42,70')).toBe(true);
  expect(button(container, 'Категория 9').props.accessibilityState).toMatchObject({
    selected: true,
  });
  expect(sees(container, NO_RESPONSE)).toBe(true);
  await tap(container, 'Повторить');
  await wait(0);
  expect(sendMoney.mock.calls).toEqual([[operation]]);
});

test('запись устарела: отправки нет, «Открыть» её удаляет', async () => {
  store({ ...operation, createdAt: NOW.getTime() - 48 * 3_600_000 });
  const { container } = await show();
  expect(sees(container, 'Повторить уже нельзя. Проверьте операции')).toBe(true);
  expect(isDisabled(button(container, RECORD))).toBe(true);
  await tap(container, 'Открыть операции');
  await wait(0);
  expect(sendMoney).not.toHaveBeenCalled();
  expect(mockStored.size).toBe(0);
  expect(jest.mocked(router.dismissTo).mock.calls).toEqual([
    [{ pathname: '/operations', params: { reveal: '2026-12-31' } }],
  ]);
});

test('не завершено пополнение: расход не отправлен, «Открыть» ведёт к пополнению', async () => {
  store({
    kind: 'savingsDeposit',
    key: operation.key,
    profileId: 1,
    createdAt: operation.createdAt,
    body: { amount_cents: 500 },
  });
  const { container } = await filled();
  await tap(container, RECORD);
  await wait(0);
  expect(sees(container, 'Не отправлено. Сначала завершите пополнение')).toBe(true);
  expect(sendMoney).not.toHaveBeenCalled();
  await tap(container, 'Открыть пополнение');
  expect(jest.mocked(router.replace).mock.calls).toEqual([['/deposit']]);
  expect(mockStored.size).toBe(1);
});

test('экран закрылся во время отправки: об отказе скажет сообщение снизу', async () => {
  const slow = deferred<unknown>();
  sendMoney.mockReturnValue(slow.promise);
  const { container, rerender } = await filled();
  await tap(container, RECORD);
  await wait(0);
  await rerender(null);
  await act(async () => slow.reject(new ApiError(400, 'invalid_input')));
  await wait(0);
  expect(mockShow.mock.calls).toEqual([[{ message: REFUSED, tone: 'error' }]]);
});

test.each([
  ['сеанс прежний', false],
  ['вышли во время отправки', true],
])('%s: сообщение о записи', async (_name, signedOut) => {
  const slow = deferred<unknown>();
  sendMoney.mockReturnValue(slow.promise);
  const { container } = await filled();
  await tap(container, RECORD);
  await wait(0);
  if (signedOut) renewSession();
  await act(async () => slow.resolve({ id: 5, amount_cents: 4270, category_id: 1 }));
  await wait(0);
  expect(mockShow).toHaveBeenCalledTimes(signedOut ? 0 : 1);
});

test('категории и баланс не загрузились: «Повторить» загружает оба', async () => {
  loadMe.mockRejectedValueOnce(new Error('нет сети'));
  loadCategories.mockRejectedValueOnce(new Error('нет сети'));
  const { container } = await show();
  expect(sees(container, 'Не удалось загрузить')).toBe(true);
  await tap(container, 'Повторить');
  await wait(0);
  expect(sees(container, 'Не удалось загрузить')).toBe(false);
  expect(button(container, 'Категория 1')).toBeDefined();
  expect(spoken(container)).toBe(
    'Мой баланс: было 1284 рубля 50 копеек, станет 1284 рубля 50 копеек',
  );
});

describe('дата', () => {
  const day = (container: TestInstance) =>
    byRole(container, 'button')
      .map((node) => String(node.props.accessibilityLabel))
      .find((label) => /^(Сегодня|Вчера|\d+ [а-я]{3}( \d{4})?)$/.test(label));

  test('выбранный день уходит на сервер, закрытие панели ничего не меняет', async () => {
    const { container } = await filled();
    await tap(container, 'Сегодня', 'Вчера, 31');
    expect(day(container)).toBe('Вчера');
    await tap(container, 'Вчера');
    await wait(1000);
    expect(chosen(container, 'Вчера, 31')).toBe(true);
    await press(
      byRole(container, 'button').findLast(({ props }) => props.accessibilityLabel === 'Закрыть')!,
    );
    await wait(1000);
    expect(day(container)).toBe('Вчера');
    await tap(container, RECORD);
    await wait(0);
    expect(sendMoney.mock.calls[0][0].body).toMatchObject({ date: '2026-12-31' });
  });

  test('пока панель открыта, клавиши суммы не работают', async () => {
    const { container } = await filled();
    await tap(container, 'Сегодня');
    expect(isDisabled(button(container, '1'))).toBe(true);
    await tap(container, 'Вчера, 31');
    expect(isDisabled(button(container, '1'))).toBe(false);
  });

  test('полночь по Минску: невыбранная дата меняется, выбранная остаётся', async () => {
    jest.setSystemTime(new Date('2026-12-30T20:59:30Z'));
    const { container } = await filled();
    jest.setSystemTime(new Date('2026-12-30T21:00:10Z'));
    // Минута ещё не прошла: экран прежний, а уходит уже новое число.
    await tap(container, RECORD);
    await wait(0);
    expect(sendMoney.mock.calls[0][0].body).toMatchObject({ date: '2026-12-31' });
  });

  test('чип замечает полночь не позже чем через минуту', async () => {
    jest.setSystemTime(new Date('2026-12-30T20:59:30Z'));
    const { container } = await filled();
    await tap(container, 'Сегодня', 'Вчера, 29');
    await wait(60_000);
    expect(day(container)).toBe('29 дек');
  });

  test('нет ответа: чип заперт и показывает отправленную дату и после полуночи', async () => {
    jest.setSystemTime(new Date('2026-12-30T20:59:30Z'));
    sendMoney.mockRejectedValueOnce(new NoResponseError('network', null));
    const { container } = await filled();
    await tap(container, RECORD);
    await wait(60_000);
    expect(day(container)).toBe('Вчера');
    expect(isDisabled(button(container, 'Вчера'))).toBe(true);

    // Отказ отпирает ввод, и «сегодня» в нём снова сегодняшнее.
    sendMoney.mockRejectedValueOnce(new ApiError(400, 'invalid_input'));
    await tap(container, 'Повторить');
    await wait(0);
    expect(day(container)).toBe('Сегодня');
    await tap(container, RECORD);
    await wait(0);
    expect(sendMoney.mock.calls.map(([{ body }]) => 'date' in body && body.date)).toEqual([
      '2026-12-30',
      '2026-12-30',
      '2026-12-31',
    ]);
  });

  test('дата прежней операции восстановлена', async () => {
    store({ ...operation, body: { ...operation.body, date: '2026-12-27' } } as PendingOperation);
    const { container } = await show();
    expect(day(container)).toBe('27 дек 2026');
  });
});

test('категория из панели встаёт на место последней плитки', async () => {
  const { container } = await filled();
  expect(sees(container, 'Категория 9')).toBe(false);
  await tap(container, 'Все');
  expect(isDisabled(button(container, '1'))).toBe(true);
  await tap(container, 'Категория 9');
  await wait(1000);
  expect(sees(container, 'Категория')).toBe(false);
  expect(chosen(container, 'Категория 9')).toBe(true);
  expect(sees(container, 'Категория 7')).toBe(false);
  await tap(container, RECORD);
  await wait(0);
  expect(sendMoney.mock.calls[0][0].body).toMatchObject({ category_id: 9 });
});

describe('доход', () => {
  beforeEach(() => loadCategories.mockResolvedValue([...CATEGORIES, ...INCOME]));

  test('сумма остаётся, категория у каждого типа своя', async () => {
    const { container } = await filled();
    await switchTo(container, 'Доход');
    expect(sees(container, '42,7')).toBe(true);
    expect(isDisabled(button(container, 'Выберите категорию'))).toBe(true);
    expect(byText(container, 'Категория 2')).toHaveLength(0);
    expect(spoken(container)).toMatch(/станет 1327 рублей 20 копеек$/);

    await tap(container, 'Подработка');
    expect(isDisabled(button(container, 'Записать доход'))).toBe(false);
    await switchTo(container, 'Расход');
    expect(chosen(container, 'Категория 2')).toBe(true);
    expect(byText(container, 'Подработка')).toHaveLength(0);
    await switchTo(container, 'Доход');
    expect(chosen(container, 'Подработка')).toBe(true);
  });

  test('по адресу с type=income уходит доход', async () => {
    mockParams = { type: 'income' };
    const { container } = await show();
    await type(container);
    await tap(container, 'Зарплата', 'Записать доход');
    await wait(0);
    expect(sendMoney.mock.calls[0][0]).toMatchObject({
      kind: 'transaction',
      body: { amount_cents: 4270, type: 'income', category_id: 20, date: '2027-01-01' },
    });
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  test('незавершённый доход показан как доход, какой бы ни был адрес', async () => {
    store({
      ...operation,
      body: { amount_cents: 210000, type: 'income', category_id: 20, date: '2026-12-31' },
    } as PendingOperation);
    const { container } = await show();
    expect(sees(container, '2\u00A0100,00')).toBe(true);
    expect(chosen(container, 'Зарплата')).toBe(true);
    expect(hasButton(container, 'Записать доход')).toBe(false);
    await switchTo(container, 'Расход');
    expect(chosen(container, 'Зарплата')).toBe(true);
  });

  test('смена типа убирает прежний отказ', async () => {
    sendMoney.mockRejectedValue(new ApiError(400, 'invalid_input'));
    const { container } = await filled();
    await tap(container, RECORD);
    await wait(0);
    expect(sees(container, REFUSED)).toBe(true);
    await switchTo(container, 'Доход');
    expect(sees(container, REFUSED)).toBe(false);
  });
});
