import { router, usePreventRemove } from 'expo-router';
import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { getCategories, updateCategory, type Category } from '@/api/categories';
import { ApiError, NoResponseError } from '@/api/client';
import { queryKeys } from '@/api/keys';
import EditCategoryScreen from '@/app/categories/[id]';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

const mockNavigation = { setOptions: jest.fn() };
const mockShow = jest.fn();
let mockId = '12';

jest.mock('expo-router', () => ({
  router: { canGoBack: () => true, back: jest.fn(), dismissTo: jest.fn() },
  useLocalSearchParams: () => ({ id: mockId }),
  useNavigation: () => mockNavigation,
  usePreventRemove: jest.fn(),
  useIsFocused: () => true,
}));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: mockShow }) }));
jest.mock('@/api/categories', () => ({ getCategories: jest.fn(), updateCategory: jest.fn() }));

const load = jest.mocked(getCategories);
const update = jest.mocked(updateCategory);
const PET = {
  id: 12,
  name: 'Питомец',
  type: 'expense',
  icon: 'paw-print',
  color: '#a3541f',
} as Category;
const FOOD = { id: 1, name: 'Продукты', type: 'expense', icon: null, color: null } as Category;
const GIFTS = { id: 2, name: 'Подарки', type: 'income', icon: null, color: null } as Category;
const SAVE = 'Сохранить';
const EXISTS = 'Такая категория уже есть';
const LOCKED = 'Тип сменить нельзя: по категории были операции';
const FAILED = 'Не удалось сохранить. Попробуйте ещё раз';
const UNKNOWN = 'Нет ответа. Проверьте список категорий, прежде чем повторять';
const ERROR = 'Не удалось загрузить';
const conflict = new ApiError(409, 'conflict');
const DELETED = { message: 'Категория удалена', tone: 'error' };

beforeEach(() => {
  jest.useFakeTimers();
  mockId = '12';
  for (const mock of [router.back, router.dismissTo, usePreventRemove, mockShow]) {
    jest.mocked(mock).mockReset();
  }
  load.mockReset().mockResolvedValue([FOOD, GIFTS, PET]);
  update.mockReset().mockImplementation(async (id, input) => ({ ...PET, ...input, id }));
});

afterEach(() => {
  jest.useRealTimers();
});

const show = () => renderScreen(<EditCategoryScreen />);
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const button = (container: TestInstance, label = SAVE) =>
  byRole(container, 'button').find((node) => node.props.accessibilityLabel === label)!;
const isDisabled = (container: TestInstance, label = SAVE) =>
  button(container, label).props.accessibilityState?.disabled === true;
const field = (container: TestInstance) =>
  container.queryAll((node) => 'secureTextEntry' in node.props)[0];
const rename = (container: TestInstance, text: string) =>
  act(async () => field(container).props.onChangeText(text));
const tab = (container: TestInstance, index: number) => press(byRole(container, 'tab')[index]);
const selectedTab = (container: TestInstance) =>
  byRole(container, 'tab').findIndex((node) => node.props.accessibilityState?.selected);
async function save(container: TestInstance) {
  await press(button(container));
  await wait(0);
}

test('форма заполнена; без изменений и после возврата к прежнему отправлять нечего', async () => {
  const { container } = await show();
  expect(field(container).props.value).toBe('Питомец');
  expect(selectedTab(container)).toBe(0);
  expect(isDisabled(container)).toBe(true);
  const edits: [() => Promise<unknown>, () => Promise<unknown>][] = [
    [() => rename(container, 'Кот'), () => rename(container, ' Питомец ')],
    [() => tab(container, 1), () => tab(container, 0)],
    [() => press(button(container, 'Кофе')), () => press(button(container, 'Лапа'))],
    // Регистр у цвета с сервера другой, а цвет тот же.
    [() => press(button(container, 'Синий')), () => press(button(container, 'Оранжевый'))],
  ];
  for (const [change, undo] of edits) {
    await change();
    expect(isDisabled(container)).toBe(false);
    await undo();
    expect(isDisabled(container)).toBe(true);
  }
  await rename(container, '  ');
  expect(isDisabled(container)).toBe(true);
  await act(async () => field(container).props.onSubmitEditing({ nativeEvent: {} }));
  expect(update).not.toHaveBeenCalled();
});

test('двойное нажатие: один запрос со всеми полями, список обновлён, экран закрыт', async () => {
  load.mockResolvedValue([{ ...PET, icon: null }, FOOD]);
  const { container, client } = await show();
  await rename(container, ' Кот ');
  const slow = deferred<Category>();
  update.mockReturnValue(slow.promise);
  await act(async () => {
    button(container).props.onClick({ nativeEvent: {} });
    button(container).props.onClick({ nativeEvent: {} });
  });
  expect(update.mock.calls).toEqual([
    [12, { name: 'Кот', type: 'expense', icon: null, color: '#a3541f' }],
  ]);
  expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(true);
  load.mockReturnValue(new Promise(() => {}));
  const saved = { ...PET, name: 'Кот' };
  await act(async () => slow.resolve(saved));
  await wait(0);
  expect(client.getQueryData(queryKeys.categories)).toEqual([saved, FOOD]);
  expect(client.isFetching({ queryKey: queryKeys.categories })).toBe(1);
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(mockShow).not.toHaveBeenCalled();
});

test('значок вне набора расходов остаётся первым, пока открыт экран', async () => {
  load.mockResolvedValue([{ ...PET, icon: 'briefcase' }]);
  const { container } = await show();
  await press(button(container, 'Лапа'));
  expect(button(container, 'Портфель')).toBeDefined();
  await press(button(container, 'Портфель'));
  expect(isDisabled(container)).toBe(true);
});

test('цвет не из набора можно вернуть после выбора другого', async () => {
  load.mockResolvedValue([{ ...PET, color: '#C2553A' }]);
  const { container } = await show();
  await press(button(container, 'Синий'));
  expect(isDisabled(container)).toBe(false);
  await press(button(container, 'Текущий цвет'));
  expect(isDisabled(container)).toBe(true);
});

test('название занято: текст, ввод сохранён', async () => {
  const { container } = await show();
  await rename(container, 'пРОДУКТЫ');
  update.mockRejectedValue(conflict);
  await save(container);
  expect(sees(container, EXISTS)).toBe(true);
  expect(field(container).props.value).toBe('пРОДУКТЫ');
  expect(router.back).not.toHaveBeenCalled();
});

describe('смена типа отклонена', () => {
  async function refuse(name: string) {
    const view = await show();
    await rename(view.container, name);
    await press(button(view.container, 'Синий'));
    await tab(view.container, 1);
    update.mockRejectedValue(conflict);
    return view;
  }

  test('были операции: тип вернулся, остальное на месте и сохраняется', async () => {
    const { container } = await refuse('Кот');
    await save(container);
    expect(sees(container, LOCKED)).toBe(true);
    expect(selectedTab(container)).toBe(0);
    expect(field(container).props.value).toBe('Кот');
    update.mockResolvedValue({ ...PET, name: 'Кот' });
    await save(container);
    expect(update.mock.lastCall?.[1]).toMatchObject({ name: 'Кот', type: 'expense' });
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  test('тёзка нового типа есть только в свежем списке: «уже есть», тип остаётся', async () => {
    const { container } = await refuse('отпуск ');
    load.mockResolvedValue([PET, { ...GIFTS, name: 'Отпуск' }]);
    await save(container);
    expect(sees(container, EXISTS)).toBe(true);
    expect(selectedTab(container)).toBe(1);
  });

  test('идущий запрос списка начат до появления тёзки: причину даёт новый', async () => {
    const { container, client } = await refuse('Отпуск');
    const old = deferred<Category[]>();
    load.mockReturnValueOnce(old.promise);
    await act(async () => void client.refetchQueries({ queryKey: queryKeys.categories }));
    load.mockResolvedValue([PET, { ...GIFTS, name: 'Отпуск' }]);
    await save(container);
    await act(async () => old.resolve([FOOD, GIFTS, PET]));
    await wait(0);
    expect(sees(container, EXISTS)).toBe(true);
    expect(sees(container, LOCKED)).toBe(false);
  });

  test('тёзка прежнего типа и сама категория не в счёт', async () => {
    const { container } = await refuse('Продукты');
    load.mockResolvedValue([FOOD, { ...PET, name: 'Продукты', type: 'income' }]);
    await save(container);
    expect(sees(container, LOCKED)).toBe(true);
  });

  test('список не прочитался: общий отказ, тип остаётся', async () => {
    const { container } = await refuse('Кот');
    load.mockRejectedValue(new NoResponseError('network', null));
    await save(container);
    expect(sees(container, FAILED)).toBe(true);
    expect(selectedTab(container)).toBe(1);
  });

  test('сеанс кончился: ошибки нет', async () => {
    const { container } = await refuse('Кот');
    load.mockRejectedValue(new ApiError(401, 'unauthorized'));
    await save(container);
    for (const text of [FAILED, LOCKED, EXISTS]) expect(sees(container, text)).toBe(false);
  });
});

test('ответа нет: повтор безопасен и возможен даже с прежними значениями', async () => {
  const { container } = await show();
  await rename(container, 'Кот');
  update.mockRejectedValue(new NoResponseError('timeout', null));
  await save(container);
  expect(sees(container, UNKNOWN)).toBe(true);
  await rename(container, 'Питомец');
  expect(sees(container, UNKNOWN)).toBe(false);
  expect(isDisabled(container)).toBe(false);
});

describe('категории больше нет', () => {
  async function expectLeft() {
    await wait(60_000);
    expect(mockShow.mock.calls).toEqual([[DELETED]]);
    expect(jest.mocked(router.dismissTo).mock.calls).toEqual([['/categories']]);
  }

  test.each(['99', 'abc'])('адрес %s', async (id) => {
    mockId = id;
    await show();
    await expectLeft();
  });

  test('удалена, пока форма открыта', async () => {
    const { container, client } = await show();
    await rename(container, 'Кот');
    load.mockResolvedValue([FOOD]);
    await act(async () => void client.refetchQueries());
    await expectLeft();
  });

  test('404 на сохранение: без ошибки в форме', async () => {
    const { container } = await show();
    await rename(container, 'Кот');
    update.mockRejectedValue(new ApiError(404, 'not_found'));
    await save(container);
    expect(sees(container, FAILED)).toBe(false);
    await expectLeft();
  });

  test('список обновился во время отправки: уходит после ответа', async () => {
    const { container, client } = await show();
    await rename(container, 'Кот');
    const slow = deferred<Category>();
    update.mockReturnValue(slow.promise);
    await save(container);
    load.mockResolvedValue([FOOD]);
    await act(async () => void client.refetchQueries());
    await wait(0);
    expect(router.dismissTo).not.toHaveBeenCalled();
    await act(async () => slow.reject(new ApiError(404, 'not_found')));
    await expectLeft();
  });
});

describe('загрузка', () => {
  test('ошибка без данных, «Повторить»', async () => {
    load.mockRejectedValue(new Error('нет сети'));
    const { container } = await show();
    expect(sees(container, ERROR)).toBe(true);
    load.mockResolvedValue([PET]);
    await press(button(container, 'Повторить'));
    await wait(0);
    expect(field(container).props.value).toBe('Питомец');
  });

  test('обновление списка начатый ввод не трогает', async () => {
    const { container, client } = await show();
    await rename(container, 'Кот');
    load.mockResolvedValue([{ ...PET, name: 'Собака' }]);
    await act(async () => void client.refetchQueries());
    await wait(0);
    expect(field(container).props.value).toBe('Кот');
  });
});
