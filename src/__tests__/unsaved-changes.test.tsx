import { router, usePreventRemove } from 'expo-router';
import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import {
  createCategory,
  deleteCategory,
  getCategories,
  updateCategory,
  type Category,
} from '@/api/categories';
import { NoResponseError } from '@/api/client';
import { createGoal, getGoal, updateGoal, type Goal } from '@/api/goals';
import EditCategoryScreen from '@/app/categories/[id]';
import NewCategoryScreen from '@/app/categories/new';
import EditGoalScreen from '@/app/goals/[id]/edit';
import NewGoalScreen from '@/app/goals/new';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

const mockNavigation = { setOptions: jest.fn(), dispatch: jest.fn() };
let mockStatus = 'signedIn';
jest.mock('expo-router', () => ({
  router: { canGoBack: () => true, back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() },
  useLocalSearchParams: () => ({ id: '7' }),
  useNavigation: () => mockNavigation,
  usePreventRemove: jest.fn(),
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: mockStatus }) }));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: jest.fn() }) }));
jest.mock('@/api/goals', () => ({
  createGoal: jest.fn(),
  getGoal: jest.fn(),
  updateGoal: jest.fn(),
}));
jest.mock('@/api/categories', () => ({
  createCategory: jest.fn(),
  deleteCategory: jest.fn(),
  getCategories: jest.fn(),
  updateCategory: jest.fn(),
}));

const TITLE = 'Выйти без сохранения?';
const NAME = 'Название';
const AMOUNT = 'Сколько накопить, BYN';
const ACTION = { type: 'GO_BACK' };
const GOAL = { id: 7, name: 'Велопоход', target_cents: 120000, status: 'active' } as Goal;
const PET = { id: 7, name: 'Питомец', type: 'expense', icon: 'paw-print', color: null } as Category;
const prevent = jest.mocked(usePreventRemove);

beforeEach(() => {
  jest.useFakeTimers();
  mockStatus = 'signedIn';
  mockNavigation.dispatch.mockClear();
  mockNavigation.setOptions.mockClear();
  prevent.mockClear();
  for (const leave of [router.back, router.replace, router.dismissTo]) {
    jest.mocked(leave).mockClear();
  }
  for (const save of [createGoal, updateGoal])
    jest.mocked(save).mockReset().mockResolvedValue(GOAL);
  for (const save of [createCategory, updateCategory]) {
    jest.mocked(save).mockReset().mockResolvedValue(PET);
  }
  jest.mocked(deleteCategory).mockReset().mockResolvedValue(undefined);
  jest.mocked(getGoal).mockReset().mockResolvedValue(GOAL);
  jest.mocked(getCategories).mockReset().mockResolvedValue([PET]);
});

afterEach(() => {
  jest.useRealTimers();
});

const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const tap = async (container: TestInstance, label: string) => {
  await press(
    byRole(container, 'button')
      .filter((node) => node.props.accessibilityLabel === label)
      .at(-1)!,
  );
  await wait(0);
};
const type = (container: TestInstance, label: string, text: string) =>
  act(async () => {
    const [field] = container.queryAll(
      ({ props }) =>
        'secureTextEntry' in props &&
        String(props['aria-label'] ?? props.accessibilityLabel).startsWith(label),
    );
    field.props.onChangeText(text);
  });
const held = () => prevent.mock.lastCall![0];
/** Так навигатор сообщает, что экран хотели закрыть. */
const close = () =>
  act(async () => prevent.mock.lastCall![1]!({ data: { action: ACTION }, repeat: () => {} }));

const FORMS = [
  ['новая цель', NewGoalScreen, '', 'Создать цель'],
  ['изменение цели', EditGoalScreen, 'Велопоход', 'Сохранить'],
  ['новая категория', NewCategoryScreen, '', 'Создать категорию'],
  ['изменение категории', EditCategoryScreen, 'Питомец', 'Сохранить'],
] as const;

describe.each(FORMS)('%s', (_name, Screen, name, submit) => {
  test('без изменений и после возврата к прежнему закрывается сразу', async () => {
    const { container } = await renderScreen(<Screen />);
    expect(held()).toBe(false);
    await type(container, NAME, 'Другое');
    expect(held()).toBe(true);
    expect(mockNavigation.setOptions).toHaveBeenLastCalledWith({ gestureEnabled: false });
    await type(container, NAME, ` ${name} `);
    expect(held()).toBe(false);
  });

  test('изменённая спрашивает; «Остаться» ничего не теряет, «Выйти» завершает действие', async () => {
    const { container } = await renderScreen(<Screen />);
    await type(container, NAME, 'Другое');
    await close();
    expect(sees(container, TITLE)).toBe(true);
    // Второе «Назад» браузера закрывает окно, а не форму.
    await close();
    expect(sees(container, TITLE)).toBe(false);
    await close();
    await tap(container, 'Остаться');
    expect(sees(container, TITLE)).toBe(false);
    expect(held()).toBe(true);
    expect(mockNavigation.dispatch).not.toHaveBeenCalled();

    await close();
    mockNavigation.dispatch.mockImplementation(() => expect(held()).toBe(false));
    await tap(container, 'Выйти');
    expect(mockNavigation.dispatch.mock.calls).toEqual([[ACTION]]);
    expect(sees(container, TITLE)).toBe(false);
  });

  test('во время отправки держит молча, после сохранения отпускает', async () => {
    const reply = deferred<never>();
    for (const save of [createGoal, updateGoal, createCategory, updateCategory]) {
      jest.mocked(save).mockReturnValue(reply.promise);
    }
    const { container } = await renderScreen(<Screen />);
    await type(container, NAME, 'Другое');
    await tap(container, submit);
    expect(held()).toBe(true);
    await close();
    expect(sees(container, TITLE)).toBe(false);
    await act(async () => reply.resolve({ ...PET, ...GOAL, type: 'expense' } as never));
    await wait(0);
    expect(held()).toBe(false);
    expect(sees(container, TITLE)).toBe(false);
  });

  test('не сохранилось: по-прежнему спрашивает', async () => {
    for (const save of [createGoal, updateGoal, createCategory, updateCategory]) {
      jest.mocked(save).mockRejectedValue(new NoResponseError('network', null));
    }
    const { container } = await renderScreen(<Screen />);
    await type(container, NAME, 'Другое');
    await tap(container, submit);
    expect(held()).toBe(true);
    expect(mockNavigation.setOptions).toHaveBeenLastCalledWith({ gestureEnabled: false });
    await close();
    expect(sees(container, TITLE)).toBe(true);
  });

  test('сеанс закончился: окна нет', async () => {
    const { container, rerender } = await renderScreen(<Screen />);
    await type(container, NAME, 'Другое');
    await close();
    mockStatus = 'signedOut';
    await rerender(<Screen />);
    expect(held()).toBe(false);
    expect(sees(container, TITLE)).toBe(false);
  });
});

test.each([
  ['1200', false],
  ['1 200,00', false],
  ['1200,5', true],
  ['', true],
  ['12,', true],
  ['абв', true],
])('сумма цели «%s»: изменена %s', async (amount, changed) => {
  const { container } = await renderScreen(<EditGoalScreen />);
  await type(container, AMOUNT, amount);
  expect(held()).toBe(changed);
});

test('тип, значок и цвет тоже изменения', async () => {
  const { container } = await renderScreen(<EditCategoryScreen />);
  for (const label of ['Кофе', 'Синий']) {
    await tap(container, label);
    expect(held()).toBe(true);
    if (label === 'Кофе') await tap(container, 'Лапа');
  }
});

test('после удаления категории вопроса нет', async () => {
  const { container } = await renderScreen(<EditCategoryScreen />);
  await type(container, NAME, 'Другое');
  await tap(container, 'Удалить категорию');
  jest.mocked(router.back).mockImplementation(() => expect(held()).toBe(false));
  await tap(container, 'Удалить');
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('цель закрыли или удалили: сохранить нельзя, вопроса нет', async () => {
  const { container, client } = await renderScreen(<EditGoalScreen />);
  await type(container, NAME, 'Другое');
  jest.mocked(getGoal).mockResolvedValue({ ...GOAL, status: 'archived' });
  await act(async () => void client.refetchQueries());
  await wait(0);
  expect(held()).toBe(false);
});
