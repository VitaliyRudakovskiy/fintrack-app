import { act } from 'react';
import { TextInput } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { login, type LoginResponse, type Profile } from '@/api/auth';
import { ApiError, NoResponseError } from '@/api/client';
import { useSession } from '@/api/session';
import LoginScreen from '@/app/(auth)/login';
import { useRevealOnKeyboard } from '@/components/auth/useRevealOnKeyboard';
import { byRole, byText, press, renderUI } from '@/test-utils/render';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }),
}));
jest.mock('@/api/auth', () => ({ login: jest.fn() }));
jest.mock('@/api/session', () => ({ useSession: jest.fn() }));
jest.mock('@/components/auth/useRevealOnKeyboard', () => ({ useRevealOnKeyboard: jest.fn() }));

const sendLogin = jest.mocked(login);
const signIn = jest.fn();
const RESPONSE: LoginResponse = { token: 'token-1', profile: { id: 1 } as Profile };

beforeEach(() => {
  jest.clearAllMocks();
  sendLogin.mockResolvedValue(RESPONSE);
  signIn.mockResolvedValue(undefined);
  jest.mocked(useSession).mockReturnValue({ status: 'signedOut', signIn, signOut: jest.fn() });
});

const field = (container: TestInstance, label: string) =>
  container.queryAll((node) => 'onChangeText' in node.props || 'secureTextEntry' in node.props)
    .find((node) => node.props['aria-label'] === label || node.props.accessibilityLabel === label)!;
const button = (container: TestInstance) =>
  byRole(container, 'button').find((node) => byText(node, 'Войти').length > 0)!;
const isDisabled = (container: TestInstance) =>
  button(container).props.accessibilityState?.disabled === true;
const isBusy = (container: TestInstance) =>
  button(container).props.accessibilityState?.busy === true;
const type = (container: TestInstance, label: string, text: string) =>
  act(async () => {
    const { props } = field(container, label);
    props.onChange?.({ nativeEvent: { text, eventCount: 1 } });
    props.onChangeText?.(text);
  });
const submitFrom = (container: TestInstance, label: string) =>
  act(async () => field(container, label).props.onSubmitEditing({ nativeEvent: {} }));

async function open(name = 'anna', password = 'secret') {
  const { container } = await renderUI(<LoginScreen />);
  if (name) await type(container, 'Логин', name);
  if (password) await type(container, 'Пароль', password);
  return container;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

test('тексты из макета, поля пустые', async () => {
  const container = await open('', '');
  for (const text of [
    'FinTrack',
    'Общий учёт денег для двоих',
    'Вход',
    'Логин',
    'Пароль',
    'Войти',
    'Аккаунт создаёт администратор. Если забыли пароль, попросите его сбросить.',
  ]) {
    expect(byText(container, text)).toHaveLength(1);
  }
  expect(field(container, 'Логин').props).toMatchObject({
    value: '',
    autoComplete: 'username',
    returnKeyType: 'next',
    secureTextEntry: false,
  });
  expect(field(container, 'Пароль').props).toMatchObject({
    value: '',
    autoComplete: 'current-password',
    returnKeyType: 'done',
    secureTextEntry: true,
  });
});

test('над клавиатурой держится обёртка кнопки', async () => {
  await open();
  expect(jest.mocked(useRevealOnKeyboard).mock.lastCall?.[0].current).toMatchObject({
    props: { testID: 'login-submit' },
  });
});

test.each([
  ['', '', true],
  ['anna', '', true],
  ['', 'secret', true],
  ['   ', 'secret', true],
  ['anna', ' ', false],
])('логин «%s» и пароль «%s»: кнопка неактивна %s', async (name, password, disabled) => {
  const container = await open(name, password);
  expect(isDisabled(container)).toBe(disabled);
  await submitFrom(container, 'Пароль');
  expect(sendLogin).toHaveBeenCalledTimes(disabled ? 0 : 1);
});

test('пробелы убираются только по краям логина; сеанс получает токен и профиль', async () => {
  const container = await open('  Anna ', ' pass ');
  await press(button(container));
  expect(sendLogin.mock.calls).toEqual([[{ login: 'Anna', password: ' pass ' }]]);
  expect(signIn.mock.calls).toEqual([['token-1', RESPONSE.profile]]);
});

test('«Далее» переводит к паролю и ничего не отправляет', async () => {
  const { focus } = TextInput.prototype as unknown as { focus: jest.Mock };
  focus.mockClear();
  const container = await open();
  await submitFrom(container, 'Логин');
  expect(focus).toHaveBeenCalledTimes(1);
  expect((focus.mock.contexts[0] as { props: object }).props).toMatchObject({
    autoComplete: 'current-password',
  });
  expect(sendLogin).not.toHaveBeenCalled();
});

test('повторное нажатие второго запроса не даёт, пока идёт первый и пока открывается сеанс', async () => {
  const answer = deferred<LoginResponse>();
  const opened = deferred<void>();
  sendLogin.mockReturnValue(answer.promise);
  signIn.mockReturnValue(opened.promise);
  const container = await open();
  // Обработчики одной перерисовки: признак загрузки на экране ещё не появился.
  await act(async () => {
    button(container).props.onClick({ nativeEvent: {} });
    button(container).props.onClick({ nativeEvent: {} });
    field(container, 'Пароль').props.onSubmitEditing({ nativeEvent: {} });
  });
  expect(isBusy(container)).toBe(true);
  for (const label of ['Логин', 'Пароль']) {
    expect(field(container, label).props.editable).toBe(false);
  }
  await act(async () => answer.resolve(RESPONSE));
  expect(isBusy(container)).toBe(true);
  await submitFrom(container, 'Пароль');
  expect(sendLogin).toHaveBeenCalledTimes(1);
  await act(async () => opened.resolve());
  expect(signIn).toHaveBeenCalledTimes(1);
});

test.each([
  ['неверный пароль', new ApiError(401, 'unauthorized')],
  ['нет сети', new NoResponseError('network', null)],
])('%s: значения на месте, можно повторить', async (_name, error) => {
  sendLogin.mockRejectedValueOnce(error);
  const container = await open('anna', 'wrong');
  await press(button(container));
  expect(signIn).not.toHaveBeenCalled();
  expect(isBusy(container)).toBe(false);
  expect(field(container, 'Логин').props).toMatchObject({ value: 'anna', editable: true });
  expect(field(container, 'Пароль').props).toMatchObject({ value: 'wrong', editable: true });

  await press(button(container));
  expect(sendLogin).toHaveBeenCalledTimes(2);
  expect(signIn).toHaveBeenCalledTimes(1);
});
