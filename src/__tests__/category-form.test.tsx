import { router, usePreventRemove } from 'expo-router';
import { act } from 'react';
import { useColorScheme } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { createCategory, type Category } from '@/api/categories';
import { ApiError, NoResponseError } from '@/api/client';
import { queryKeys } from '@/api/keys';
import NewCategoryScreen from '@/app/categories/new';
import { clearCreatedCategory, publishCreatedCategory } from '@/lib/createdCategory';
import { byRole, byText, flatStyle, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

const mockNavigation = { setOptions: jest.fn() };
let mockType: string | undefined;

jest.mock('expo-router', () => ({
  router: { canGoBack: () => true, back: jest.fn() },
  useLocalSearchParams: () => ({ type: mockType }),
  useNavigation: () => mockNavigation,
  usePreventRemove: jest.fn(),
  useIsFocused: () => true,
}));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/api/categories', () => ({ createCategory: jest.fn() }));
jest.mock('@/lib/createdCategory', () => ({
  publishCreatedCategory: jest.fn(),
  clearCreatedCategory: jest.fn(),
}));

const create = jest.mocked(createCategory);
const CREATED = { id: 12, name: 'Питомец', type: 'expense', icon: 'paw-print' } as Category;
const SUBMIT = 'Создать категорию';
const EXISTS = 'Такая категория уже есть';
const FAILED = 'Не удалось создать категорию. Попробуйте ещё раз';
const UNKNOWN = 'Нет ответа. Проверьте список категорий, прежде чем повторять';
const ORANGE = { light: '#A3541F', dark: '#EBA06C' };
const GREY = { light: '#4F5E58', dark: '#A9B7B0' };

beforeEach(() => {
  jest.useFakeTimers();
  mockType = undefined;
  for (const mock of [
    router.back,
    usePreventRemove,
    publishCreatedCategory,
    clearCreatedCategory,
  ]) {
    jest.mocked(mock).mockReset();
  }
  create.mockReset().mockResolvedValue(CREATED);
});

afterEach(() => {
  jest.mocked(useColorScheme).mockReturnValue('light');
  jest.useRealTimers();
});

const show = () => renderScreen(<NewCategoryScreen />);
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const button = (container: TestInstance, label = SUBMIT) =>
  byRole(container, 'button').find((node) => node.props.accessibilityLabel === label)!;
const isDisabled = (node: TestInstance) => node.props.accessibilityState?.disabled === true;
const field = (container: TestInstance) =>
  container.queryAll((node) => 'secureTextEntry' in node.props)[0];
const type = (container: TestInstance, text: string) =>
  act(async () => field(container).props.onChangeText(text));
const selectedTab = (container: TestInstance) =>
  byRole(container, 'tab').findIndex((node) => node.props.accessibilityState?.selected);
function sample(container: TestInstance) {
  const [node] = container.queryAll(({ props }) => props.testID === 'category-sample');
  const [glyph] = node.queryAll(({ props }) => String(props.testID).startsWith('phosphor'));
  return [flatStyle(node).backgroundColor, glyph.props.testID];
}
const DOTS = 'phosphor-react-native-dots-three-outline-fill';
const PAW = 'phosphor-react-native-paw-print-fill';

async function filled() {
  const view = await show();
  await type(view.container, ' Питомец ');
  await press(button(view.container, 'Лапа'));
  await press(button(view.container, 'Оранжевый'));
  return view;
}

test.each([
  ['income', 1],
  ['expense', 0],
  [undefined, 0],
  ['чужое', 0],
])('тип из адреса %s', async (param, tab) => {
  mockType = param;
  const { container } = await show();
  expect(selectedTab(container)).toBe(tab);
  expect(isDisabled(button(container))).toBe(true);
  expect(clearCreatedCategory).toHaveBeenCalledTimes(1);
});

test.each(['light', 'dark'] as const)(
  'схема %s: образец меняется сразу, на сервер уходит светлый цвет',
  async (scheme) => {
    jest.mocked(useColorScheme).mockReturnValue(scheme);
    const { container } = await show();
    expect(sample(container)).toEqual([GREY[scheme], DOTS]);
    await press(button(container, 'Лапа'));
    expect(sample(container)).toEqual([GREY[scheme], PAW]);
    await press(button(container, 'Оранжевый'));
    expect(sample(container)).toEqual([ORANGE[scheme], PAW]);
    await type(container, ' Питомец ');
    await press(button(container));
    expect(create.mock.calls).toEqual([
      [{ name: 'Питомец', type: 'expense', icon: 'paw-print', color: ORANGE.light }],
    ]);
  },
);

test('смена типа сохраняет ввод; портфель есть только у доходов', async () => {
  const { container } = await filled();
  expect(button(container, 'Портфель')).toBeUndefined();
  await press(byRole(container, 'tab')[1]);
  expect(selectedTab(container)).toBe(1);
  expect(field(container).props.value).toBe(' Питомец ');
  expect(sample(container)).toEqual([ORANGE.light, PAW]);
  await press(button(container, 'Портфель'));
  await press(byRole(container, 'tab')[0]);
  // Выбранный значок остаётся виден и там, где его обычно нет.
  expect(button(container, 'Портфель')).toBeDefined();
});

test('пустое название не отправить, без значка и цвета можно', async () => {
  const { container } = await show();
  await type(container, '   ');
  await act(async () => field(container).props.onSubmitEditing({ nativeEvent: {} }));
  expect(create).not.toHaveBeenCalled();
  await type(container, 'Кафе');
  await press(button(container));
  expect(create.mock.calls[0][0]).toEqual({
    name: 'Кафе',
    type: 'expense',
    icon: null,
    color: null,
  });
});

test('двойное нажатие: один запрос, ввод заперт; затем прежний экран и новая категория в списке', async () => {
  const slow = deferred<Category>();
  create.mockReturnValue(slow.promise);
  const { container, client } = await filled();
  client.setQueryData(queryKeys.categories, [{ id: 1 }]);
  await act(async () => {
    button(container).props.onClick({ nativeEvent: {} });
    button(container).props.onClick({ nativeEvent: {} });
    field(container).props.onSubmitEditing({ nativeEvent: {} });
  });
  expect(create).toHaveBeenCalledTimes(1);
  expect(field(container).props.editable).toBe(false);
  expect(isDisabled(button(container, 'Закрыть'))).toBe(true);
  expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(true);
  await press(button(container, 'Кофе'));
  await press(button(container, 'Синий'));
  expect(sample(container)).toEqual([ORANGE.light, PAW]);

  await act(async () => slow.resolve(CREATED));
  await wait(0);
  expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(false);
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(jest.mocked(publishCreatedCategory).mock.calls).toEqual([[CREATED]]);
  expect(client.getQueryData(queryKeys.categories)).toEqual([{ id: 1 }, CREATED]);
  expect(client.getQueryState(queryKeys.categories)?.isInvalidated).toBe(true);
});

test('списка в кэше нет: неполный не появляется', async () => {
  const { container, client } = await filled();
  await press(button(container));
  await wait(0);
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(client.getQueryData(queryKeys.categories)).toBeUndefined();
});

test('название занято: текст остаётся до смены названия или типа, список устарел', async () => {
  create.mockRejectedValue(new ApiError(409, 'conflict'));
  const { container, client } = await filled();
  client.setQueryData(queryKeys.categories, []);
  for (const edit of [() => type(container, 'Питомцы'), () => press(byRole(container, 'tab')[1])]) {
    await press(button(container));
    await wait(0);
    expect(sees(container, EXISTS)).toBe(true);
    await press(button(container, 'Кофе'));
    await press(button(container, 'Синий'));
    expect(sees(container, EXISTS)).toBe(true);
    await edit();
    expect(sees(container, EXISTS)).toBe(false);
  }
  expect(client.getQueryState(queryKeys.categories)?.isInvalidated).toBe(true);
  expect(router.back).not.toHaveBeenCalled();
});

test.each([
  ['отказ', new ApiError(400, 'validation_error'), FAILED],
  ['ответа нет', new NoResponseError('timeout', null), UNKNOWN],
  ['ошибка 500', new ApiError(500, 'internal_error'), UNKNOWN],
])('%s: ввод на месте, повтор только по нажатию', async (_name, error, text) => {
  create.mockRejectedValue(error);
  const { container } = await filled();
  await press(button(container));
  await wait(120_000);
  expect(sees(container, text)).toBe(true);
  expect(field(container).props.value).toBe(' Питомец ');
  expect(create).toHaveBeenCalledTimes(1);
  await press(button(container));
  expect(create).toHaveBeenCalledTimes(2);
  await press(button(container, 'Кофе'));
  expect(sees(container, text)).toBe(false);
});
