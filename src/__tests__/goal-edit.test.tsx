import { router, usePreventRemove } from 'expo-router';
import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { ApiError, NoResponseError } from '@/api/client';
import { getGoal, updateGoal, type Goal } from '@/api/goals';
import { queryKeys } from '@/api/keys';
import EditGoalScreen from '@/app/goals/[id]/edit';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

const mockShow = jest.fn();
const mockNavigation = { setOptions: jest.fn() };
let mockId = '7';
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
jest.mock('@/api/goals', () => ({ getGoal: jest.fn(), updateGoal: jest.fn() }));

const GOAL = {
  id: 7,
  name: 'Ноутбук',
  target_cents: 300000,
  current_cents: 124000,
  status: 'active',
} as Goal;
const load = jest.mocked(getGoal);
const update = jest.mocked(updateGoal);
const dismissTo = jest.mocked(router.dismissTo);
const NAME = 'Название';
const AMOUNT = 'Сколько накопить, BYN';
const SAVE = 'Сохранить';
const CLOSED = 'Закрытую цель нельзя изменить';
const FAILED = 'Не удалось сохранить. Попробуйте ещё раз';
const UNKNOWN = 'Нет ответа. Попробуйте ещё раз';
const ERROR = 'Не удалось загрузить';

beforeEach(() => {
  jest.useFakeTimers();
  mockId = '7';
  for (const mock of [mockShow, dismissTo, router.back]) jest.mocked(mock).mockReset();
  load.mockReset().mockResolvedValue(GOAL);
  update.mockReset().mockImplementation(async (_id, input) => ({ ...GOAL, ...input }));
});

afterEach(() => {
  jest.useRealTimers();
});

const show = () => renderScreen(<EditGoalScreen />);
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const button = (container: TestInstance, label = SAVE) =>
  byRole(container, 'button').find((node) => node.props.accessibilityLabel === label)!;
const isDisabled = (container: TestInstance) =>
  button(container).props.accessibilityState?.disabled === true;
const field = (container: TestInstance, label: string) =>
  container
    .queryAll((node) => 'onChangeText' in node.props)
    .find(({ props }) =>
      String(props['aria-label'] ?? props.accessibilityLabel).startsWith(label),
    )!;
const type = (container: TestInstance, label: string, text: string) =>
  act(async () => field(container, label).props.onChangeText(text));
const save = async (container: TestInstance) => {
  await press(button(container));
  await wait(0);
};

test('поля заполнены, без изменений кнопка неактивна и после возврата прежних значений', async () => {
  const { container } = await show();
  expect(byRole(container, 'header').map((node) => node.children.join(''))).toEqual([
    'Изменить цель',
  ]);
  expect(field(container, NAME).props.value).toBe('Ноутбук');
  expect(field(container, AMOUNT).props.value).toBe('3\u00A0000,00');
  expect(isDisabled(container)).toBe(true);
  for (const [label, changed, same] of [
    [NAME, 'Ноутбук 16', ' Ноутбук '],
    [AMOUNT, '3000,01', '3000'],
    [AMOUNT, '', '3 000,0'],
  ]) {
    await type(container, label, changed);
    expect([changed, isDisabled(container)]).toEqual([changed, false]);
    await type(container, label, same);
    expect([same, isDisabled(container)]).toEqual([same, true]);
  }
  await act(async () => field(container, AMOUNT).props.onSubmitEditing({ nativeEvent: {} }));
  expect(update).not.toHaveBeenCalled();
});

test.each([
  ['сумму убрали', '', null],
  ['меньше накопленной', '100', 10000],
])('%s: уходят оба поля, экран закрыт, новые данные на месте', async (_name, text, target) => {
  const { container, client } = await show();
  client.setQueryData(queryKeys.goals.list, [GOAL]);
  await type(container, AMOUNT, text);
  let blocked: boolean | undefined;
  dismissTo.mockImplementation(() => {
    blocked = jest.mocked(usePreventRemove).mock.lastCall?.[0];
  });
  await act(async () => {
    button(container).props.onClick({ nativeEvent: {} });
    button(container).props.onClick({ nativeEvent: {} });
  });
  await wait(0);
  expect(update.mock.calls).toEqual([[7, { name: 'Ноутбук', target_cents: target }]]);
  expect(dismissTo.mock.calls).toEqual([['/goals/7']]);
  expect(blocked).toBe(false);
  expect(client.getQueryState(queryKeys.goals.list)?.isInvalidated).toBe(true);
});

test('цель без суммы: поле пустое', async () => {
  load.mockResolvedValue({ ...GOAL, target_cents: null });
  const { container } = await show();
  expect(field(container, AMOUNT).props.value).toBe('');
  expect(isDisabled(container)).toBe(true);
});

test('форма ждёт свежих данных, а потом чужие изменения ввод не трогают', async () => {
  const slow = deferred<Goal>();
  load.mockReturnValueOnce(slow.promise);
  const { container, client } = await show();
  await act(async () => client.setQueryData(queryKeys.goals.detail(7), GOAL));
  expect(field(container, NAME)).toBeUndefined();
  await act(async () => slow.resolve({ ...GOAL, name: 'Ноутбук Макса' }));
  await wait(0);
  expect(field(container, NAME).props.value).toBe('Ноутбук Макса');
  await type(container, NAME, 'Мой');
  await act(async () => client.setQueryData(queryKeys.goals.detail(7), GOAL));
  expect(field(container, NAME).props.value).toBe('Мой');
});

test.each([
  ['отказ', new ApiError(400, 'validation_error'), FAILED],
  ['нет ответа', new NoResponseError('network', null), UNKNOWN],
])('%s: ввод на месте, повтор возможен', async (_name, error, text) => {
  update.mockRejectedValueOnce(error);
  const { container } = await show();
  await type(container, NAME, 'Мой');
  await save(container);
  expect(sees(container, text)).toBe(true);
  expect(field(container, NAME).props).toMatchObject({ value: 'Мой', editable: true });
  await save(container);
  expect(update).toHaveBeenCalledTimes(2);
  expect(dismissTo).toHaveBeenCalledTimes(1);
});

test('после потерянного ответа прежние значения тоже можно сохранить: на сервере могли быть новые', async () => {
  update.mockRejectedValueOnce(new NoResponseError('network', null));
  const { container } = await show();
  await type(container, NAME, 'Мой');
  await save(container);
  await type(container, NAME, 'Ноутбук');
  expect(isDisabled(container)).toBe(false);
  await save(container);
  expect(update.mock.lastCall).toEqual([7, { name: 'Ноутбук', target_cents: 300000 }]);
});

test('409: цель закрыта, правка текст не убирает, экран остаётся', async () => {
  update.mockRejectedValueOnce(new ApiError(409, 'conflict'));
  const { container } = await show();
  await type(container, NAME, 'Мой');
  await save(container);
  await type(container, NAME, 'Мой 2');
  expect(sees(container, CLOSED) && isDisabled(container)).toBe(true);
  await act(async () => field(container, AMOUNT).props.onSubmitEditing({ nativeEvent: {} }));
  await save(container);
  expect(update).toHaveBeenCalledTimes(1);
  expect(dismissTo).not.toHaveBeenCalled();
  await press(button(container, 'Закрыть'));
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('цель закрыли, пока форма открыта', async () => {
  const { container, client } = await show();
  await type(container, NAME, 'Мой');
  await act(async () =>
    client.setQueryData(queryKeys.goals.detail(7), { ...GOAL, status: 'archived' }),
  );
  await wait(0);
  expect(sees(container, CLOSED) && isDisabled(container)).toBe(true);
  expect(field(container, NAME).props.value).toBe('Мой');
  expect(dismissTo).not.toHaveBeenCalled();
});

test('закрыта ещё до открытия: вместо формы её экран', async () => {
  load.mockResolvedValue({ ...GOAL, status: 'archived' });
  const { container } = await show();
  expect(field(container, NAME)).toBeUndefined();
  expect(dismissTo.mock.calls).toEqual([['/goals/7']]);
});

const expectGone = () => {
  expect(mockShow.mock.calls).toEqual([[{ message: 'Цель удалена', tone: 'error' }]]);
  expect(dismissTo.mock.calls).toEqual([['/savings']]);
};

test('404 при сохранении: цель удалена', async () => {
  update.mockRejectedValueOnce(new ApiError(404, 'not_found'));
  const { container } = await show();
  await type(container, NAME, 'Мой');
  let blocked: boolean | undefined;
  dismissTo.mockImplementation(() => {
    blocked = jest.mocked(usePreventRemove).mock.lastCall?.[0];
  });
  await save(container);
  expectGone();
  expect(blocked).toBe(false);
  expect(isDisabled(container)).toBe(true);
});

test.each(['7', 'abc'])('при открытии цели «%s» уже нет', async (id) => {
  mockId = id;
  load.mockRejectedValue(new ApiError(404, 'not_found'));
  await show();
  expectGone();
});

test('не загрузилась: «Повторить»', async () => {
  load.mockRejectedValueOnce(new Error('нет сети'));
  const { container } = await show();
  expect(sees(container, ERROR)).toBe(true);
  await press(button(container, 'Повторить'));
  await wait(0);
  expect(field(container, NAME).props.value).toBe('Ноутбук');
});
