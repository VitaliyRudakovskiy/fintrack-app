import { router } from 'expo-router';
import { act, useEffect as mockUseEffect } from 'react';
import type { TestInstance } from 'test-renderer';

import { getCategories, type Category } from '@/api/categories';
import { queryKeys } from '@/api/keys';
import CategoriesScreen from '@/app/categories/index';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';
import { palettes } from '@/theme/colors';

jest.mock('expo-router', () => ({
  router: { navigate: jest.fn() },
  useFocusEffect: (effect: () => void) => mockUseEffect(effect, [effect]),
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/api/categories', () => ({ getCategories: jest.fn() }));

const category = (id: number, name: string, fields: Partial<Category> = {}) =>
  ({ id, name, type: 'expense', icon: 'coffee', color: '#A3541F', ...fields }) as Category;
const CATEGORIES = [
  category(3, 'Кафе'),
  category(4, 'Зарплата', { type: 'income', icon: 'briefcase' }),
  category(5, 'Без вида', { icon: null, color: null }),
  category(6, 'Чужой значок', { icon: 'rocket' }),
];
const NOTE = 'Категории общие для вас двоих.';
const EMPTY = 'Категорий пока нет';
const ERROR = 'Не удалось загрузить';
const failure = new Error('нет сети');
const load = jest.mocked(getCategories);
const navigate = jest.mocked(router.navigate);

beforeEach(() => {
  jest.useFakeTimers();
  navigate.mockClear();
  load.mockReset().mockResolvedValue(CATEGORIES);
});

afterEach(() => {
  jest.useRealTimers();
});

const show = () => renderScreen(<CategoriesScreen />);
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const button = (container: TestInstance, label: string) =>
  byRole(container, 'button').find((node) => node.props.accessibilityLabel === label)!;
const rows = (container: TestInstance) =>
  byRole(container, 'button')
    .map((node) => node.props.accessibilityLabel)
    .filter((label) => !['Назад', 'Добавить', 'Повторить'].includes(label));
const openIncome = (container: TestInstance) => press(byRole(container, 'tab')[1]);

test('на вкладке только свой тип; «+» и строка передают тип и номер', async () => {
  const { container } = await show();
  expect(rows(container)).toEqual(['Кафе', 'Без вида', 'Чужой значок']);
  expect(sees(container, NOTE)).toBe(true);
  await press(button(container, 'Добавить'));
  await press(button(container, 'Кафе'));
  await openIncome(container);
  expect(rows(container)).toEqual(['Зарплата']);
  await press(button(container, 'Добавить'));
  await press(button(container, 'Зарплата'));
  expect(navigate.mock.calls).toEqual([
    ['/categories/new?type=expense'],
    ['/categories/3'],
    ['/categories/new?type=income'],
    ['/categories/4'],
  ]);
});

test.each([
  ['Без вида', palettes.light['cat-other']],
  ['Чужой значок', '#A3541F'],
])('«%s»: значок-замена', async (name, color) => {
  const { container } = await show();
  const [icon] = button(container, name).queryAll((node) =>
    String(node.props.testID).startsWith('phosphor-react-native-'),
  );
  expect(icon.props.testID).toBe('phosphor-react-native-dots-three-outline-regular');
  expect(icon.props.color).toBe(color);
});

test('в этом типе пусто: «Готовый набор», «+» и вкладки на месте', async () => {
  load.mockResolvedValue(CATEGORIES.slice(0, 1));
  const { container } = await show();
  await openIncome(container);
  expect(sees(container, EMPTY)).toBe(true);
  expect(sees(container, NOTE)).toBe(false);
  expect(button(container, 'Добавить')).toBeDefined();
  expect(byRole(container, 'tab')).toHaveLength(2);
  await press(button(container, 'Готовый набор'));
  expect(navigate.mock.calls).toEqual([['/categories/presets']]);
});

test('загрузка, ошибка, «Повторить»', async () => {
  const slow = deferred<Category[]>();
  load.mockReturnValueOnce(slow.promise);
  const { container } = await show();
  expect(byRole(container, 'progressbar')).toHaveLength(1);
  expect(sees(container, EMPTY)).toBe(false);
  await act(async () => slow.reject(failure));
  await wait(0);
  expect(sees(container, ERROR)).toBe(true);
  expect(sees(container, EMPTY)).toBe(false);
  await press(button(container, 'Повторить'));
  await wait(0);
  expect(sees(container, ERROR)).toBe(false);
  expect(rows(container)).toHaveLength(3);
});

test('обновление не удалось: прежний список под полосой ошибки', async () => {
  const { container, client } = await show();
  load.mockRejectedValueOnce(failure);
  await act(async () => client.refetchQueries({ queryKey: queryKeys.categories }));
  await wait(0);
  expect(byRole(container, 'alert')).toHaveLength(1);
  expect(rows(container)).toHaveLength(3);
});
