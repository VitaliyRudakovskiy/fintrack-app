import type { TestInstance } from 'test-renderer';

import { getCategories, type Category } from '@/api/categories';
import { NoResponseError } from '@/api/client';
import { CategorySheet } from '@/components/category/CategorySheet';
import { AppText } from '@/components/ui/AppText';
import { byRole, byText, press } from '@/test-utils/render';
import { renderScreen, wait } from '@/test-utils/screen';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/api/categories', () => ({ getCategories: jest.fn() }));
jest.mock('@/api/transactions', () => ({
  getTransactions: async () => [{ category_id: 3 }],
}));

const CATEGORIES = [
  { id: 1, name: 'Продукты', type: 'expense', icon: null, color: null },
  { id: 2, name: 'Зарплата', type: 'income', icon: null, color: null },
  { id: 3, name: 'Кафе', type: 'expense', icon: 'coffee', color: '#A4541A' },
] as Category[];
const load = jest.mocked(getCategories);
const onSelect = jest.fn();
const onClose = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
  onSelect.mockClear();
  onClose.mockClear();
  load.mockReset().mockResolvedValue(CATEGORIES);
});

afterEach(() => {
  jest.useRealTimers();
});

const show = async (footer?: string) =>
  (
    await renderScreen(
      <CategorySheet
        type="expense"
        value={3}
        visible
        onSelect={onSelect}
        onClose={onClose}
        footer={footer ? <AppText variant="body">{footer}</AppText> : undefined}
      />,
    )
  ).container;
const rows = (container: TestInstance) =>
  byRole(container, 'button')
    .filter((node) => node.props.accessibilityLabel !== 'Закрыть')
    .map(({ props }) => [props.accessibilityLabel, props.accessibilityState?.selected === true]);

test('категории одного типа, частые первыми, выбрана одна', async () => {
  const container = await show();
  expect(rows(container)).toEqual([
    ['Кафе', true],
    ['Продукты', false],
  ]);
});

test('выбор передаёт категорию и закрывает панель, крестик только закрывает', async () => {
  const container = await show();
  const tap = (label: string) =>
    press(byRole(container, 'button').find((node) => node.props.accessibilityLabel === label)!);
  await tap('Закрыть');
  expect(onSelect).not.toHaveBeenCalled();
  expect(onClose).toHaveBeenCalledTimes(1);
  await tap('Продукты');
  expect(onSelect.mock.calls).toEqual([[1]]);
  expect(onClose).toHaveBeenCalledTimes(2);
});

test('низ панели виден, если передан', async () => {
  expect(byText(await show('Низ'), 'Низ')).toHaveLength(1);
});

test('загрузка, ошибка и повтор', async () => {
  load.mockReturnValueOnce(new Promise(() => {}));
  const loading = await show('Низ');
  expect(byRole(loading, 'progressbar')).toHaveLength(1);

  load.mockRejectedValueOnce(new NoResponseError('network', null));
  const container = await show();
  expect(byText(container, 'Не удалось загрузить')).toHaveLength(1);
  await press(
    byRole(container, 'button').find((node) => node.props.accessibilityLabel === 'Повторить')!,
  );
  await wait(0);
  expect(rows(container)).toHaveLength(2);
});
