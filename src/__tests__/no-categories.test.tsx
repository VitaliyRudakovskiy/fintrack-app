import { router } from 'expo-router';
import type { TestInstance } from 'test-renderer';

import { getCategories, type Category } from '@/api/categories';
import { NoResponseError } from '@/api/client';
import { queryKeys } from '@/api/keys';
import { resetMoneyState } from '@/api/useMoneyMutation';
import { OperationForm } from '@/components/operation/OperationForm';
import { clearCreatedCategory, publishCreatedCategory } from '@/lib/createdCategory';
import { returnToScreen, useFocusEffectMock as mockFocusEffect } from '@/test-utils/focus';
import { byRole, byText, press } from '@/test-utils/render';
import { renderScreen, wait } from '@/test-utils/screen';

const mockNavigation = { setOptions: jest.fn() };
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), push: jest.fn() },
  useNavigation: () => mockNavigation,
  usePreventRemove: jest.fn(),
  useIsFocused: () => true,
  useFocusEffect: (effect: () => void) => mockFocusEffect(effect),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));
jest.mock('@/lib/storage', () => ({ getItem: async () => ({ ok: true, value: null }) }));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: jest.fn() }) }));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('@/api/auth', () => ({ getMe: async () => ({ id: 1, balance_cents: 150000 }) }));
jest.mock('@/api/categories', () => ({ getCategories: jest.fn() }));
jest.mock('@/api/transactions', () => ({ getTransactions: async () => [] }));
jest.mock('@/api/money', () => ({ sendMoneyOperation: jest.fn() }));
jest.mock('@/api/invalidate', () => ({ invalidateAfter: async () => {} }));

const TITLE = 'Сначала нужна категория';
const category = (id: number, type: string) =>
  ({ id, name: `Категория ${id}`, type, icon: null, color: null }) as Category;
const load = jest.mocked(getCategories);

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  resetMoneyState();
  clearCreatedCategory();
  jest.mocked(router.navigate).mockClear();
  jest.mocked(router.push).mockClear();
  load.mockReset().mockResolvedValue([]);
});

afterEach(() => {
  jest.useRealTimers();
});

const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const button = (container: TestInstance, label: string) =>
  byRole(container, 'button').find((node) => node.props.accessibilityLabel === label);
const tap = async (container: TestInstance, ...labels: string[]) => {
  for (const label of labels) await press(button(container, label)!);
};

test.each([
  ['expense', 'Записать расход'],
  ['income', 'Записать доход'],
])('нет категорий для %s: блок вместо плиток, кнопка «%s» неактивна', async (type, record) => {
  load.mockResolvedValue([category(1, type === 'income' ? 'expense' : 'income')]);
  const { container } = await renderScreen(<OperationForm type={type} />);
  expect(sees(container, TITLE)).toBe(true);
  expect(button(container, 'Все')).toBeUndefined();
  expect(button(container, 'Сегодня')).toBeDefined();
  for (const key of ['', '5']) {
    if (key) await tap(container, key);
    expect(button(container, record)?.props.accessibilityState).toMatchObject({ disabled: true });
  }
  await tap(container, 'Создать', 'Готовый набор');
  expect(jest.mocked(router.navigate).mock.calls).toEqual([
    [`/categories/new?type=${type}`],
    ['/categories/presets'],
  ]);
});

test('загрузка и ошибка: блока нет', async () => {
  load.mockReturnValueOnce(new Promise(() => {}));
  const loading = await renderScreen(<OperationForm />);
  expect(sees(loading.container, TITLE)).toBe(false);

  load.mockRejectedValueOnce(new NoResponseError('network', null));
  const { container } = await renderScreen(<OperationForm />);
  expect(sees(container, TITLE)).toBe(false);
  expect(sees(container, 'Не удалось загрузить')).toBe(true);
  await tap(container, 'Повторить');
  await wait(0);
  expect(sees(container, TITLE)).toBe(true);
});

test('созданная категория выбрана, сумма на месте', async () => {
  const { container, client } = await renderScreen(<OperationForm />);
  await tap(container, '5');
  publishCreatedCategory({ id: 7, type: 'expense' });
  await returnToScreen();
  // Список мог обновиться позже возврата.
  client.setQueryData(queryKeys.categories, [category(7, 'expense')]);
  await wait(0);
  expect(button(container, 'Категория 7')?.props.accessibilityState).toMatchObject({
    selected: true,
  });
  expect(button(container, 'Записать расход')?.props.accessibilityState?.disabled).not.toBe(true);
  expect(sees(container, TITLE)).toBe(false);
});

test.each([
  [{}, 'expense'],
  [{ type: 'income' }, 'income'],
  [{ source: 'savings' }, 'expense'],
])('«Новая категория» из панели, %j: один переход, созданная выбрана', async (params, type) => {
  load.mockResolvedValue([1, 2].map((id) => category(id, type)));
  const { container, client } = await renderScreen(<OperationForm {...params} />);
  await tap(container, '5', 'Категория 1', 'Все');
  const create = button(container, 'Новая категория')!;
  await press(create);
  await press(create);
  expect(jest.mocked(router.push).mock.calls).toEqual([[`/categories/new?type=${type}`]]);
  await wait(1000);
  expect(button(container, 'Новая категория')).toBeUndefined();

  publishCreatedCategory({ id: 9, type: type as Category['type'] });
  await returnToScreen();
  // Список ещё прежний: операцию без видимой категории не записать.
  expect(button(container, 'Выберите категорию')).toBeDefined();
  client.setQueryData(
    queryKeys.categories,
    [1, 2, 9].map((id) => category(id, type)),
  );
  await wait(0);
  expect(button(container, 'Категория 9')?.props.accessibilityState).toMatchObject({
    selected: true,
  });
  expect(button(container, type === 'income' ? 'Записать доход' : 'Записать расход')).toBeDefined();
  expect(button(container, 'Новая категория')).toBeUndefined();
});

test('экран категории закрыт без создания: выбор прежний', async () => {
  load.mockResolvedValue([category(1, 'expense')]);
  const { container } = await renderScreen(<OperationForm />);
  await tap(container, '5', 'Категория 1', 'Все', 'Новая категория');
  await wait(1000);
  await returnToScreen();
  expect(button(container, 'Категория 1')?.props.accessibilityState).toMatchObject({
    selected: true,
  });
  expect(button(container, 'Записать расход')).toBeDefined();
});

test('категория другого типа не выбирается и тип не меняет', async () => {
  load.mockResolvedValue([category(1, 'expense'), category(8, 'income')]);
  const { container } = await renderScreen(<OperationForm />);
  await tap(container, '5', 'Категория 1');
  publishCreatedCategory({ id: 8, type: 'income' });
  await returnToScreen();
  expect(button(container, 'Категория 1')?.props.accessibilityState).toMatchObject({
    selected: true,
  });
  expect(button(container, 'Записать расход')).toBeDefined();
  await press(byRole(container, 'tab')[1]);
  expect(button(container, 'Выберите категорию')).toBeDefined();
});
