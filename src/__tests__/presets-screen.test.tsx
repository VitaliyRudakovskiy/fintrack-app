import { router, usePreventRemove } from 'expo-router';
import { act } from 'react';
import { useColorScheme } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { createCategory, getCategories, type Category } from '@/api/categories';
import { ApiError, NoResponseError } from '@/api/client';
import { renewSession } from '@/api/currentSession';
import { queryKeys } from '@/api/keys';
import CategoryPresetsScreen from '@/app/categories/presets';
import { createLabel, PRESETS } from '@/components/category/presets';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

jest.mock('expo-router', () => ({
  router: { canGoBack: () => true, back: jest.fn() },
  useNavigation: () => ({ setOptions: jest.fn() }),
  usePreventRemove: jest.fn(),
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/api/categories', () => ({ createCategory: jest.fn(), getCategories: jest.fn() }));

const load = jest.mocked(getCategories);
const create = jest.mocked(createCategory);
const NONE = 'Не удалось создать категории';
const PICKED = [
  'Продукты',
  'Кафе',
  'Транспорт',
  'Жильё',
  'Здоровье',
  'Подарки',
  'Досуг',
  'Зарплата',
  'Подработка',
];
const own = (name: string, type = 'expense') => ({ id: 1, name, type }) as Category;
const conflict = new ApiError(409, 'conflict');
const broken = new ApiError(500, 'internal_error');

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(router.back).mockClear();
  jest.mocked(usePreventRemove).mockClear();
  load.mockReset().mockResolvedValue([]);
  let id = 100;
  create.mockReset().mockImplementation(async (input) => ({ ...input, id: ++id }) as Category);
});

afterEach(() => {
  jest.mocked(useColorScheme).mockReturnValue('light');
  jest.useRealTimers();
});

const show = () => renderScreen(<CategoryPresetsScreen />);
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const cards = (container: TestInstance) => byRole(container, 'checkbox');
const labelOf = ({ props }: TestInstance) => props['aria-label'] ?? props.accessibilityLabel;
const card = (container: TestInstance, name: string) =>
  cards(container).find((node) => labelOf(node) === name)!;
const isChecked = ({ props }: TestInstance) => props.accessibilityState?.checked === true;
const checked = (container: TestInstance) => cards(container).filter(isChecked).map(labelOf);
const isDisabled = ({ props }: TestInstance) => props.accessibilityState?.disabled === true;
const button = (container: TestInstance, label: string) =>
  byRole(container, 'button').find((node) => node.props.accessibilityLabel === label)!;
const sent = () => create.mock.calls.map(([{ name }]) => name);
async function tap(container: TestInstance, label: string) {
  await press(button(container, label));
  await wait(0);
}

test.each([
  [0, 'Создать 0 категорий'],
  [1, 'Создать 1 категорию'],
  [2, 'Создать 2 категории'],
  [5, 'Создать 5 категорий'],
  [11, 'Создать 11 категорий'],
])('подпись кнопки для %i', (count, label) => {
  expect(createLabel(count)).toBe(label);
});

test('11 карточек, отмечены 9; создаются по порядку, светлым цветом, по одной', async () => {
  jest.mocked(useColorScheme).mockReturnValue('dark');
  const { container, client } = await show();
  expect(cards(container).map(labelOf)).toEqual(PRESETS.map(({ name }) => name));
  expect(checked(container)).toEqual(PICKED);
  const glyph = card(container, 'Зарплата').queryAll(({ props }) => props.color === '#74D3A0');
  expect(glyph.length).toBeGreaterThan(0);

  const first = deferred<Category>();
  create.mockReturnValueOnce(first.promise);
  await tap(container, 'Создать 9 категорий');
  expect(sent()).toEqual(['Продукты']);
  await act(async () => first.resolve({ ...own('Продукты'), id: 100 }));
  await wait(0);
  expect(sent()).toEqual(PICKED);
  expect(create.mock.calls[0][0]).toEqual({
    name: 'Продукты',
    type: 'expense',
    icon: 'shopping-cart',
    color: '#26704A',
  });
  expect(create.mock.calls[7][0]).toEqual({
    name: 'Зарплата',
    type: 'income',
    icon: 'briefcase',
    color: '#1B7446',
  });
  expect(client.getQueryData<Category[]>(queryKeys.categories)).toEqual([]);
  expect(load).toHaveBeenCalledTimes(2);
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('созданные видны в списке сразу, не дожидаясь ответа сервера', async () => {
  const { container, client } = await show();
  load.mockReturnValue(new Promise(() => {}));
  await tap(container, 'Создать 9 категорий');
  const names = client.getQueryData<Category[]>(queryKeys.categories)?.map(({ name }) => name);
  expect(names).toEqual(PICKED);
});

test('отметка снимается и ставится; без отметок создавать нечего', async () => {
  const { container } = await show();
  await press(card(container, 'Возврат'));
  await press(card(container, 'Кафе'));
  expect(checked(container)).toEqual([...PICKED.filter((name) => name !== 'Кафе'), 'Возврат']);
  for (const node of cards(container).filter(isChecked)) await press(node);
  expect(isDisabled(button(container, 'Создать 0 категорий'))).toBe(true);
});

test('существующие отмечены, не нажимаются и не создаются; тип различается', async () => {
  load.mockResolvedValue([own(' пРОДУКТЫ '), own('Другое'), own('Зарплата', 'expense')]);
  const { container } = await show();
  expect(checked(container)).toEqual([...PICKED.slice(0, 7), 'Другое', 'Зарплата', 'Подработка']);
  expect(isDisabled(card(container, 'Другое'))).toBe(true);
  expect(isDisabled(card(container, 'Продукты'))).toBe(true);
  expect(isDisabled(card(container, 'Зарплата'))).toBe(false);
  await press(card(container, 'Продукты'));
  await tap(container, 'Создать 8 категорий');
  expect(sent()).toEqual(PICKED.slice(1));
});

test('уже были на сервере: это успех', async () => {
  create.mockRejectedValue(conflict);
  const { container } = await show();
  await tap(container, 'Создать 9 категорий');
  expect(sent()).toEqual(PICKED);
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('двойное нажатие: по одному запросу; карточки заперты, экран не закрыть', async () => {
  const first = deferred<Category>();
  create.mockReturnValueOnce(first.promise);
  const { container } = await show();
  const node = button(container, 'Создать 9 категорий');
  await act(async () => {
    node.props.onClick({ nativeEvent: {} });
    node.props.onClick({ nativeEvent: {} });
  });
  expect(cards(container).every(isDisabled)).toBe(true);
  expect(isDisabled(button(container, 'Закрыть'))).toBe(true);
  expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(true);
  await act(async () => first.resolve(own('Продукты')));
  await wait(0);
  expect(sent()).toEqual(PICKED);
  expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(false);
});

test('отказ одной не мешает остальным; повтор создаёт только несозданные', async () => {
  create.mockImplementation(async (input) => {
    if (input.name === 'Кафе') throw broken;
    if (input.name === 'Досуг') throw conflict;
    return own(input.name, input.type);
  });
  const { container } = await show();
  load.mockReturnValue(new Promise(() => {}));
  await tap(container, 'Создать 9 категорий');
  expect(sent()).toEqual(PICKED);
  expect(sees(container, NONE)).toBe(true);
  expect(router.back).not.toHaveBeenCalled();
  create.mockClear().mockResolvedValue(own('Кафе'));
  await tap(container, 'Повторить');
  expect(sent()).toEqual(['Кафе']);
  expect(router.back).toHaveBeenCalledTimes(1);
});

test.each(['network', 'timeout'] as const)('нет связи (%s): дальше не шлём', async (reason) => {
  create
    .mockResolvedValueOnce(own('Продукты'))
    .mockRejectedValueOnce(new NoResponseError(reason, null));
  const { container } = await show();
  load.mockReturnValue(new Promise(() => {}));
  await tap(container, 'Создать 9 категорий');
  expect(sent()).toEqual(['Продукты', 'Кафе']);
  await tap(container, 'Повторить');
  expect(sent().slice(2)).toEqual(PICKED.slice(1));
});

test.each([
  ['401', async () => Promise.reject(new ApiError(401, 'unauthorized'))],
  [
    'сеанс сменился',
    async () => {
      renewSession();
      return own('Продукты');
    },
  ],
])('%s: остановка без ошибки и перехода', async (_name, answer) => {
  create.mockImplementationOnce(answer);
  const { container, client } = await show();
  await tap(container, 'Создать 9 категорий');
  expect(create).toHaveBeenCalledTimes(1);
  expect(sees(container, NONE)).toBe(false);
  expect(router.back).not.toHaveBeenCalled();
  expect(client.getQueryData(queryKeys.categories)).toEqual([]);
});

test('загрузка, ошибка, «Повторить»', async () => {
  const slow = deferred<Category[]>();
  load.mockReturnValueOnce(slow.promise);
  const { container } = await show();
  expect(byRole(container, 'progressbar').length).toBeGreaterThan(0);
  await act(async () => slow.reject(new Error('нет сети')));
  await wait(0);
  expect(sees(container, 'Не удалось загрузить')).toBe(true);
  await tap(container, 'Повторить');
  expect(cards(container)).toHaveLength(11);
});
