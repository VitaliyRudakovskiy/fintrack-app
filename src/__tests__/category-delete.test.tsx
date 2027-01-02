import { router } from 'expo-router';
import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { deleteCategory, getCategories, updateCategory, type Category } from '@/api/categories';
import { ApiError, NoResponseError } from '@/api/client';
import { renewSession } from '@/api/currentSession';
import { queryKeys } from '@/api/keys';
import EditCategoryScreen from '@/app/categories/[id]';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

const mockNavigation = { setOptions: jest.fn() };
const mockShow = jest.fn();
jest.mock('expo-router', () => ({
  router: { canGoBack: () => true, back: jest.fn(), dismissTo: jest.fn() },
  useLocalSearchParams: () => ({ id: '12' }),
  useNavigation: () => mockNavigation,
  usePreventRemove: jest.fn(),
  useIsFocused: () => true,
}));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: mockShow }) }));
jest.mock('@/api/categories', () => ({
  getCategories: jest.fn(),
  updateCategory: jest.fn(),
  deleteCategory: jest.fn(),
}));

const load = jest.mocked(getCategories);
const remove = jest.mocked(deleteCategory);
const PET = { id: 12, name: 'Питомец', type: 'expense', icon: null, color: null } as Category;
const FOOD = { id: 1, name: 'Продукты', type: 'expense', icon: null, color: null } as Category;
const ROW = 'Удалить категорию';
const TITLE = 'Удалить категорию «Питомец»?';
const REFUSED = 'Удалить нельзя: по категории были операции';
const NOTE =
  'Удалённые операции тоже считаются. Тип сменить нельзя, название, значок и цвет можно.';
const FAILED = 'Не удалось удалить. Попробуйте ещё раз';
const gone = new ApiError(404, 'not_found');

beforeEach(() => {
  jest.useFakeTimers();
  for (const mock of [router.back, router.dismissTo, mockShow]) jest.mocked(mock).mockReset();
  load.mockReset().mockResolvedValue([FOOD, PET]);
  remove.mockReset().mockResolvedValue(undefined);
  jest.mocked(updateCategory).mockReset().mockResolvedValue(PET);
});

afterEach(() => {
  jest.useRealTimers();
});

const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const button = (container: TestInstance, label: string) =>
  byRole(container, 'button')
    .filter((node) => node.props.accessibilityLabel === label)
    .at(-1)!;
async function tap(container: TestInstance, label: string) {
  await press(button(container, label));
  await wait(0);
}
const field = (container: TestInstance) =>
  container.queryAll((node) => 'secureTextEntry' in node.props)[0];

/** Окно поверх формы, в которой уже сменили название и тип. */
async function ask() {
  const view = await renderScreen(<EditCategoryScreen />);
  await act(async () => field(view.container).props.onChangeText('Кот'));
  await press(byRole(view.container, 'tab')[1]);
  await tap(view.container, ROW);
  return view;
}

test('в окне сохранённое название; «Оставить» ничего не отправляет', async () => {
  const { container } = await ask();
  expect(sees(container, TITLE)).toBe(true);
  expect(sees(container, 'Она пропадёт у вас двоих.')).toBe(true);
  await tap(container, 'Оставить');
  expect(sees(container, TITLE)).toBe(false);
  expect(field(container).props.value).toBe('Кот');
  expect(remove).not.toHaveBeenCalled();
});

test.each([
  ['удалена', async () => {}],
  ['её уже удалили', async () => Promise.reject(gone)],
])('%s: сразу пропала из списка, экран закрыт без сообщений', async (_name, answer) => {
  const { container, client } = await ask();
  remove.mockImplementation(answer);
  load.mockReturnValue(new Promise(() => {}));
  await tap(container, 'Удалить');
  expect(remove.mock.calls).toEqual([[12]]);
  expect(client.getQueryData(queryKeys.categories)).toEqual([FOOD]);
  expect(client.isFetching({ queryKey: queryKeys.categories })).toBe(1);
  await wait(60_000);
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(router.dismissTo).not.toHaveBeenCalled();
  expect(mockShow).not.toHaveBeenCalled();
});

test('были операции: тип прежний и не меняется, остальное сохраняется', async () => {
  const { container } = await ask();
  remove.mockRejectedValue(new ApiError(409, 'conflict'));
  await tap(container, 'Удалить');
  expect(sees(container, TITLE)).toBe(false);
  expect(sees(container, REFUSED) && sees(container, NOTE)).toBe(true);
  expect(button(container, ROW)).toBeUndefined();
  expect(byRole(container, 'tab')).toHaveLength(0);
  expect(field(container).props.value).toBe('Кот');
  await tap(container, 'Сохранить');
  expect(jest.mocked(updateCategory).mock.calls).toEqual([
    [12, { name: 'Кот', type: 'expense', icon: null, color: null }],
  ]);
  expect(router.back).toHaveBeenCalledTimes(1);
});

test.each([
  ['нет ответа', new NoResponseError('network', null)],
  ['ошибка сервера', new ApiError(500, 'internal_error')],
])('%s: ошибка в окне, список перечитан, можно повторить', async (_name, error) => {
  const { container } = await ask();
  remove.mockRejectedValueOnce(error);
  load.mockClear();
  await tap(container, 'Удалить');
  expect(sees(container, TITLE) && sees(container, FAILED)).toBe(true);
  expect(load).toHaveBeenCalledTimes(1);
  await tap(container, 'Удалить');
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('два нажатия: один запрос; во время удаления окно не закрыть', async () => {
  const { container } = await ask();
  const reply = deferred<void>();
  remove.mockReturnValue(reply.promise);
  const confirm = button(container, 'Удалить');
  await act(async () => {
    confirm.props.onClick({ nativeEvent: {} });
    confirm.props.onClick({ nativeEvent: {} });
  });
  await tap(container, 'Оставить');
  expect(sees(container, TITLE)).toBe(true);
  expect(remove).toHaveBeenCalledTimes(1);
  await act(async () => reply.resolve());
  await wait(0);
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('пропала из списка при открытом окне: сообщения нет, пока окно не закрыто', async () => {
  const { container, client } = await ask();
  load.mockResolvedValue([FOOD]);
  await act(async () => void client.refetchQueries());
  await wait(0);
  expect(sees(container, TITLE)).toBe(true);
  expect(mockShow).not.toHaveBeenCalled();
  await tap(container, 'Оставить');
  expect(mockShow.mock.calls).toEqual([[{ message: 'Категория удалена', tone: 'error' }]]);
  expect(router.dismissTo).toHaveBeenCalledTimes(1);
});

test('сеанс сменился или кончился, пока удаляли: тихо', async () => {
  const { container, client } = await ask();
  remove.mockRejectedValueOnce(new ApiError(401, 'unauthorized'));
  await tap(container, 'Удалить');
  expect(sees(container, FAILED)).toBe(false);

  const reply = deferred<void>();
  remove.mockReturnValue(reply.promise);
  await tap(container, 'Удалить');
  renewSession();
  await act(async () => reply.resolve());
  await wait(0);
  expect(client.getQueryData(queryKeys.categories)).toEqual([FOOD, PET]);
  expect(router.back).not.toHaveBeenCalled();
  await tap(container, 'Удалить');
  expect(remove).toHaveBeenCalledTimes(2);
});

test('пока форма отправляется, удалить нельзя', async () => {
  const { container } = await ask();
  await tap(container, 'Оставить');
  jest.mocked(updateCategory).mockReturnValue(new Promise(() => {}));
  await tap(container, 'Сохранить');
  await tap(container, ROW);
  expect(sees(container, TITLE)).toBe(false);
});
