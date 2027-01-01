import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { getCategories } from '@/api/categories';
import { getProfiles } from '@/api/profiles';
import { FilterSheet } from '@/components/operations/FilterSheet';
import {
  OperationFiltersProvider,
  useOperationFilters,
  type OperationFilters,
} from '@/lib/operationFilters';
import { byRole, byText, press } from '@/test-utils/render';
import { renderScreen, wait } from '@/test-utils/screen';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/api/categories', () => ({ getCategories: jest.fn() }));
jest.mock('@/api/profiles', () => ({ getProfiles: jest.fn() }));

const loadCategories = jest.mocked(getCategories);
const loadProfiles = jest.mocked(getProfiles);
const category = (id: number, name: string, type: string) => ({
  id,
  name,
  type,
  icon: null,
  color: null,
});
const EMPTY: OperationFilters = { type: null, categoryId: null, authorId: null };

let filters: ReturnType<typeof useOperationFilters>;
const see = (next: typeof filters) => {
  filters = next;
};
const onClose = jest.fn();
function Probe({ visible }: { visible: boolean }) {
  see(useOperationFilters());
  return <FilterSheet visible={visible} onClose={onClose} />;
}
const screen = (visible: boolean) => (
  <OperationFiltersProvider>
    <Probe visible={visible} />
  </OperationFiltersProvider>
);

beforeEach(() => {
  jest.useFakeTimers();
  onClose.mockClear();
  loadCategories
    .mockReset()
    .mockResolvedValue([
      category(1, 'Зарплата', 'income'),
      category(2, 'Досуг', 'expense'),
      category(3, 'Подарки', 'income'),
      category(4, 'Подарки', 'expense'),
    ] as never);
  loadProfiles.mockReset().mockResolvedValue([
    { id: 1, name: 'Анна', color: '#8A3B5C' },
    { id: 2, name: 'Максим', color: '#2B5F8A' },
  ]);
});

afterEach(() => {
  jest.useRealTimers();
});

const open = async () => {
  const view = await renderScreen(screen(false));
  await view.rerender(screen(true));
  return view;
};
const labels = (container: TestInstance) =>
  byRole(container, 'button').map((node) => String(node.props.accessibilityLabel));
const button = (container: TestInstance, label: string) =>
  byRole(container, 'button').find((node) => node.props.accessibilityLabel === label);
const tap = async (container: TestInstance, ...names: string[]) => {
  for (const name of names) await press(button(container, name)!);
};
const chosen = (container: TestInstance) =>
  byRole(container, 'button')
    .filter((node) => node.props.accessibilityState?.selected === true)
    .map((node) => node.props.accessibilityLabel);

test('без фильтров: «Все», «Оба», «Любая»', async () => {
  const { container } = await open();
  expect(chosen(container)).toEqual(['Все', 'Оба']);
  expect(labels(container)).toEqual([
    'Закрыть',
    'Все',
    'Расходы',
    'Доходы',
    'Оба',
    'Анна',
    'Максим',
    'Категория, Любая',
    'Сбросить',
    'Показать',
  ]);
});

test('меняет только «Показать»', async () => {
  const { container } = await open();
  await tap(container, 'Расходы', 'Максим', 'Категория, Любая', 'Досуг');
  expect(chosen(container)).toEqual(['Расходы', 'Максим']);
  expect(filters.filters).toEqual(EMPTY);
  expect(onClose).not.toHaveBeenCalled();
  await tap(container, 'Показать');
  expect(filters.filters).toEqual({ type: 'expense', categoryId: 2, authorId: 2 });
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('закрытие без «Показать» ничего не меняет, в том числе после «Сбросить»', async () => {
  const { container, rerender } = await open();
  const applied: OperationFilters = { type: 'expense', categoryId: 2, authorId: 1 };
  await act(async () => filters.setFilters(applied));
  for (const change of ['Доходы', 'Сбросить']) {
    await rerender(screen(false));
    await rerender(screen(true));
    expect(chosen(container)).toEqual(['Расходы', 'Анна']);
    await tap(container, change);
    expect(button(container, 'Категория, Любая')).toBeDefined();
    await tap(container, 'Закрыть');
    expect(filters.filters).toEqual(applied);
  }
});

test('«Сбросить» очищает только черновик и не закрывает панель', async () => {
  const { container } = await open();
  await tap(container, 'Доходы', 'Анна', 'Сбросить');
  expect(chosen(container)).toEqual(['Все', 'Оба']);
  expect(onClose).not.toHaveBeenCalled();
});

test.each([
  ['Доходы', 'Категория, Любая'],
  ['Расходы', 'Категория, Досуг'],
  ['Все', 'Категория, Досуг'],
])('«Досуг», затем тип «%s»: %s', async (type, expected) => {
  const { container } = await open();
  await tap(container, 'Категория, Любая', 'Досуг');
  // Сама категория тип не меняет.
  expect(chosen(container)).toEqual(['Все', 'Оба']);
  await tap(container, type);
  expect(button(container, expected)).toBeDefined();
});

describe('список категорий', () => {
  test('расходы, затем доходы; одинаковые названия подписаны', async () => {
    const { container } = await open();
    await tap(container, 'Категория, Любая');
    expect(byText(container, 'Категория')).toHaveLength(1);
    expect(labels(container)).toEqual([
      'Закрыть',
      'Любая',
      'Досуг',
      'Подарки, Расходы',
      'Зарплата',
      'Подарки, Доходы',
    ]);
    expect(chosen(container)).toEqual(['Любая']);
  });

  test('только выбранный тип', async () => {
    const { container } = await open();
    await tap(container, 'Доходы', 'Категория, Любая');
    expect(labels(container)).toEqual(['Закрыть', 'Любая', 'Зарплата', 'Подарки']);
  });

  test('крестик возвращает к фильтрам, «Любая» снимает категорию', async () => {
    const { container } = await open();
    await tap(container, 'Категория, Любая', 'Досуг', 'Категория, Досуг', 'Закрыть');
    expect(onClose).not.toHaveBeenCalled();
    expect(button(container, 'Категория, Досуг')).toBeDefined();
    await tap(container, 'Категория, Досуг', 'Любая');
    expect(button(container, 'Категория, Любая')).toBeDefined();
  });
});

test('категории не загрузились: остальное работает, «Повторить» загружает', async () => {
  loadCategories.mockRejectedValueOnce(new Error('нет сети'));
  const { container } = await open();
  expect(byText(container, 'Не удалось загрузить')).toHaveLength(1);
  await tap(container, 'Расходы', 'Анна');
  expect(chosen(container)).toEqual(['Расходы', 'Анна']);
  await tap(container, 'Повторить');
  await wait(0);
  expect(byText(container, 'Не удалось загрузить')).toHaveLength(0);
  expect(loadProfiles).toHaveBeenCalledTimes(1);
  await tap(container, 'Категория, Любая');
  expect(button(container, 'Досуг')).toBeDefined();
});
