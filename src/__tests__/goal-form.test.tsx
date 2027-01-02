import { router, usePreventRemove } from 'expo-router';
import { act } from 'react';
import { TextInput } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { ApiError, NoResponseError } from '@/api/client';
import { createGoal, type Goal } from '@/api/goals';
import { queryKeys } from '@/api/keys';
import NewGoalScreen from '@/app/goals/new';
import { goalInput, isWrongAmount } from '@/components/goal/goalFormInput';
import { Button } from '@/components/ui/Button';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

const mockNavigation = { setOptions: jest.fn() };

jest.mock('expo-router', () => ({
  router: { canGoBack: () => true, back: jest.fn(), replace: jest.fn() },
  useNavigation: () => mockNavigation,
  usePreventRemove: jest.fn(),
  useIsFocused: () => true,
}));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/api/goals', () => ({ createGoal: jest.fn() }));
jest.mock('@/components/ui/Button', () => ({
  Button: jest.fn(jest.requireActual('@/components/ui/Button').Button),
}));

const create = jest.mocked(createGoal);
const GOAL = { id: 9, name: 'Велопоход', target_cents: 120050 } as Goal;
const SUBMIT = 'Создать цель';
const NAME = 'Название';
const AMOUNT = 'Сколько накопить, BYN';
const HINT = 'Сумму можно не указывать. Накопить больше тоже можно.';
const WRONG = 'Неверная сумма';
const FAILED = 'Не удалось создать цель. Попробуйте ещё раз';
const UNKNOWN = 'Нет ответа. Проверьте список целей, прежде чем повторять';
const { focus, isFocused } = TextInput.prototype as unknown as Record<string, jest.Mock>;

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(router.replace).mockClear();
  jest.mocked(usePreventRemove).mockClear();
  focus.mockClear();
  isFocused.mockReset().mockReturnValue(false);
  create.mockReset().mockResolvedValue(GOAL);
});

afterEach(() => {
  jest.useRealTimers();
});

const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const button = (container: TestInstance, label = SUBMIT) =>
  byRole(container, 'button').find((node) => node.props.accessibilityLabel === label)!;
const isDisabled = (node: TestInstance) => node.props.accessibilityState?.disabled === true;
/** В приложении подсказка или ошибка входит в имя поля. */
const named = ({ props }: { props: Record<string, unknown> }, label: string) =>
  String(props['aria-label'] ?? props.accessibilityLabel).startsWith(label);
const field = (container: TestInstance, label: string) =>
  container
    .queryAll((node) => 'onChangeText' in node.props || 'secureTextEntry' in node.props)
    .find((node) => named(node, label))!;
const type = (container: TestInstance, label: string, text: string) =>
  act(async () => field(container, label).props.onChangeText(text));
const focusedLabels = () =>
  focus.mock.contexts.map((node) =>
    [NAME, AMOUNT].find((label) => named(node as Parameters<typeof named>[0], label)),
  );

async function open(name = 'Велопоход', amount = '1200,5') {
  const view = await renderScreen(<NewGoalScreen />);
  if (name) await type(view.container, NAME, name);
  if (amount) await type(view.container, AMOUNT, amount);
  return view;
}

describe('goalInput', () => {
  test.each([
    ['', null],
    ['   ', null],
    ['1200,5', 120050],
    ['1200.5', 120050],
    ['1 200,50', 120050],
    ['1\u00A0200,50', 120050],
    ['0,01', 1],
  ])('сумма «%s» даёт %s', (amount, target_cents) => {
    expect(goalInput(' Отпуск ', amount)).toEqual({ name: 'Отпуск', target_cents });
    expect(isWrongAmount(amount, true)).toBe(false);
  });

  test.each(['abc', '1,234', '-5', '1,2,3', '1234567890'])('«%s» неверна сразу', (amount) => {
    expect(goalInput('Отпуск', amount)).toBeNull();
    expect(isWrongAmount(amount, false)).toBe(true);
  });

  test.each(['0', '0,', '0,00'])('«%s» неверна, только когда ввод закончен', (amount) => {
    expect(goalInput('Отпуск', amount)).toBeNull();
    expect(isWrongAmount(amount, false)).toBe(false);
    expect(isWrongAmount(amount, true)).toBe(true);
  });

  test.each(['', '  '])('без названия «%s» цели нет', (name) => {
    expect(goalInput(name, '5')).toBeNull();
  });
});

test('поля из макета, фокус в названии, без названия кнопка неактивна', async () => {
  const { container } = await open('', '');
  expect(byRole(container, 'header').map((node) => node.children.join(''))).toEqual(['Новая цель']);
  expect(sees(container, HINT)).toBe(true);
  expect(focusedLabels()).toEqual([NAME]);
  expect(field(container, AMOUNT).props.keyboardType).toBe('decimal-pad');
  expect(isDisabled(button(container))).toBe(true);
  await type(container, NAME, 'Отпуск');
  expect(isDisabled(button(container))).toBe(false);
  await act(async () => field(container, NAME).props.onSubmitEditing({ nativeEvent: {} }));
  expect(focusedLabels()).toEqual([NAME, AMOUNT]);
  expect(create).not.toHaveBeenCalled();
});

test('ноль: ошибка после ухода из поля, правка её убирает', async () => {
  const { container } = await open('Отпуск', '0');
  expect(isDisabled(button(container))).toBe(true);
  expect(sees(container, WRONG)).toBe(false);
  await act(async () => field(container, AMOUNT).props.onBlur({ nativeEvent: {} }));
  expect(sees(container, WRONG)).toBe(true);
  await type(container, AMOUNT, '0,5');
  expect(sees(container, WRONG)).toBe(false);
  expect(isDisabled(button(container))).toBe(false);
});

test('два нажатия и Enter: один запрос; после ответа форма заменена экраном цели', async () => {
  const slow = deferred<Goal>();
  create.mockReturnValue(slow.promise);
  const { container, client } = await open('  Велопоход ');
  client.setQueryData(queryKeys.goals.list, []);
  await act(async () => {
    button(container).props.onClick({ nativeEvent: {} });
    button(container).props.onClick({ nativeEvent: {} });
    field(container, AMOUNT).props.onSubmitEditing({ nativeEvent: {} });
  });
  await press(button(container));
  expect(create.mock.calls).toEqual([[{ name: 'Велопоход', target_cents: 120050 }]]);
  expect(field(container, NAME).props.editable).toBe(false);
  expect(field(container, AMOUNT).props.editable).toBe(false);
  expect(isDisabled(button(container, 'Закрыть'))).toBe(true);
  expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(true);

  let blocked: boolean | undefined;
  jest.mocked(router.replace).mockImplementation(() => {
    blocked = jest.mocked(usePreventRemove).mock.lastCall?.[0];
  });
  await act(async () => slow.resolve(GOAL));
  await wait(0);
  expect(jest.mocked(router.replace).mock.calls).toEqual([['/goals/9']]);
  expect(blocked).toBe(false);
  expect(client.getQueryData(queryKeys.goals.detail(9))).toEqual(GOAL);
  expect(client.getQueryState(queryKeys.goals.list)?.isInvalidated).toBe(true);
  // Экран ещё закрывается: вторую цель создать нельзя, и ввод заперт.
  for (const label of [NAME, AMOUNT]) expect(field(container, label).props.editable).toBe(false);
  expect(isDisabled(button(container, 'Закрыть'))).toBe(true);
  await press(button(container));
  expect(create).toHaveBeenCalledTimes(1);
});

test('отказ: текст, ввод на месте, фокус вернулся, можно повторить', async () => {
  const slow = deferred<Goal>();
  create.mockReturnValueOnce(slow.promise);
  const { container } = await open();
  isFocused.mockImplementation(function (this: Parameters<typeof named>[0]) {
    return named(this, AMOUNT);
  });
  focus.mockClear();
  await act(async () => field(container, AMOUNT).props.onSubmitEditing({ nativeEvent: {} }));
  expect(focusedLabels()).toEqual([]);
  await act(async () => slow.reject(new ApiError(400, 'validation_error')));
  expect(sees(container, FAILED)).toBe(true);
  expect(field(container, NAME).props).toMatchObject({ value: 'Велопоход', editable: true });
  expect(field(container, AMOUNT).props.value).toBe('1200,5');
  expect(focusedLabels()).toEqual([AMOUNT]);
  await press(button(container));
  await wait(0);
  expect(create).toHaveBeenCalledTimes(2);
  expect(router.replace).toHaveBeenCalledTimes(1);
});

test.each([
  ['нет сети', new NoResponseError('network', null)],
  ['ответ не разобран', new NoResponseError('bad_response', 201)],
  ['ошибка 500', new ApiError(500, 'internal_error')],
])('%s: повторить нельзя, пока поле не изменили; список устарел', async (_name, error) => {
  create.mockRejectedValue(error);
  const { container, client } = await open();
  client.setQueryData(queryKeys.goals.list, []);
  await press(button(container));
  await wait(120_000);
  expect(create).toHaveBeenCalledTimes(1);
  expect(sees(container, UNKNOWN)).toBe(true);
  expect(isDisabled(button(container))).toBe(true);
  // Не disabled: в вебе кнопка потеряла бы фокус сразу после нажатия.
  expect(jest.mocked(Button).mock.lastCall?.[0]).toMatchObject({ disabled: false, blocked: true });
  expect(field(container, NAME).props.value).toBe('Велопоход');
  expect(client.getQueryState(queryKeys.goals.list)?.isInvalidated).toBe(true);
  await act(async () => field(container, AMOUNT).props.onSubmitEditing({ nativeEvent: {} }));
  expect(create).toHaveBeenCalledTimes(1);

  await type(container, AMOUNT, '1300');
  expect(sees(container, UNKNOWN)).toBe(false);
  expect(isDisabled(button(container))).toBe(false);
});

test('сеанс истёк: форма об этом не говорит', async () => {
  create.mockRejectedValue(new ApiError(401, 'unauthorized'));
  const { container } = await open();
  await press(button(container));
  await wait(0);
  expect(byRole(container, 'alert')).toHaveLength(0);
});
