import { act } from 'react';
import { TextInput } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { login, type LoginResponse, type Profile } from '@/api/auth';
import { ApiError, NoResponseError } from '@/api/client';
import { useSession } from '@/api/session';
import LoginScreen from '@/app/(auth)/login';
import { SLOW_AFTER_MS, trackRequest } from '@/api/slowRequests';
import { useRevealOnKeyboard } from '@/components/auth/useRevealOnKeyboard';
import { loginError } from '@/lib/loginError';
import { byRole, byText, press, renderUI } from '@/test-utils/render';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }),
}));
jest.mock('@/api/auth', () => ({ login: jest.fn() }));
jest.mock('@/api/session', () => ({ useSession: jest.fn() }));
jest.mock('@/components/auth/useRevealOnKeyboard', () => ({ useRevealOnKeyboard: jest.fn() }));

const mockHide = jest.fn();
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ hide: mockHide }) }));

const sendLogin = jest.mocked(login);
const signIn = jest.fn();
const RESPONSE: LoginResponse = { token: 'token-1', profile: { id: 1 } as Profile };

beforeEach(() => {
  jest.clearAllMocks();
  isFocused.mockReset().mockReturnValue(false);
  sendLogin.mockResolvedValue(RESPONSE);
  signIn.mockResolvedValue(undefined);
  setSession(false);
});

const setSession = (expired: boolean) =>
  jest.mocked(useSession).mockReturnValue({
    status: 'signedOut',
    expired,
    signIn,
    signOut: jest.fn(),
    logoutAndSignOut: jest.fn(),
  });

const field = (container: TestInstance, label: string) =>
  container
    .queryAll((node) => 'onChangeText' in node.props || 'secureTextEntry' in node.props)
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

const AGAIN = 'Войдите снова';
const WAKING = 'Сервер запускается, это займёт до минуты';
const WRONG = 'Неверный логин или пароль';
const LIMIT = 'Слишком много попыток. Подождите минуту';
const OFFLINE = 'Нет связи с сервером. Проверьте интернет';
const OTHER = 'Не удалось войти. Попробуйте ещё раз';

const { focus, isFocused } = TextInput.prototype as unknown as Record<string, jest.Mock>;
/** Поля, которые получали фокус. */
const focused = () =>
  focus.mock.contexts.map((node) => (node as TestInstance).props.autoComplete as string);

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

test('над клавиатурой держатся пароль, ошибка и кнопка', async () => {
  sendLogin.mockRejectedValue(new ApiError(401, 'unauthorized'));
  const container = await open();
  await press(button(container));
  const [target, error] = jest.mocked(useRevealOnKeyboard).mock.lastCall!;
  const [visible] = container.queryAll((node) => node.props.testID === 'login-visible');
  expect(target.current).toMatchObject({ props: { testID: 'login-visible' } });
  expect(error).not.toBeNull();
  expect(field(visible, 'Логин')).toBeUndefined();
  expect(field(visible, 'Пароль')).toBeDefined();
  expect(byText(visible, WRONG)).toHaveLength(1);
  expect(button(visible)).toBeDefined();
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
  [WRONG, 'warning-circle', new ApiError(401, 'unauthorized')],
  [LIMIT, 'warning-circle', new ApiError(429, 'too_many_requests')],
  [LIMIT, 'warning-circle', new NoResponseError('bad_response', 429)],
  [OFFLINE, 'wifi-slash', new NoResponseError('network', null)],
  [OFFLINE, 'wifi-slash', new NoResponseError('timeout', null)],
  [OTHER, 'warning-circle', new NoResponseError('bad_response', 502)],
  [OTHER, 'warning-circle', new NoResponseError('bad_response', 401)],
  [OTHER, 'warning-circle', new ApiError(500, 'internal_error')],
  [OTHER, 'warning-circle', new Error('EXPO_PUBLIC_API_URL is not set')],
])('«%s», значок %s: %s', (message, icon, error) => {
  expect(loginError(error)).toEqual({ message, icon });
});

test('неверный пароль: логин на месте, пароль пуст и в фокусе, ошибка видна', async () => {
  const answer = deferred<LoginResponse>();
  sendLogin.mockReturnValueOnce(answer.promise);
  const container = await open('anna', 'wrong');
  await press(button(container));
  focus.mockClear();
  await act(async () => answer.reject(new ApiError(401, 'unauthorized')));
  expect(field(container, 'Логин').props).toMatchObject({ value: 'anna', editable: true });
  expect(field(container, 'Пароль').props).toMatchObject({ value: '', editable: true });
  expect(focused()).toEqual(['current-password']);
  expect(byText(container, WRONG)).toHaveLength(1);
  expect(isDisabled(container)).toBe(true);
  expect(signIn).not.toHaveBeenCalled();
});

test.each(['username', 'current-password', null])(
  'другая ошибка: фокус возвращается туда, где был (%s)',
  async (name) => {
    const answer = deferred<LoginResponse>();
    sendLogin.mockReturnValueOnce(answer.promise);
    const container = await open();
    isFocused.mockImplementation(function (this: TestInstance) {
      return this.props.autoComplete === name;
    });
    // Обработчик возвращает промис отправки: act ждал бы ответа.
    await act(async () => {
      field(container, 'Пароль').props.onSubmitEditing({ nativeEvent: {} });
    });
    // В неактивном поле фокуса уже нет.
    isFocused.mockReturnValue(false);
    focus.mockClear();
    await act(async () => answer.reject(new NoResponseError('network', null)));
    expect(focused()).toEqual(name ? [name] : []);
  },
);

test.each(['Логин', 'Пароль'])('ввод в поле «%s» убирает ошибку', async (label) => {
  sendLogin.mockRejectedValueOnce(new ApiError(401, 'unauthorized'));
  const container = await open();
  await press(button(container));
  expect(byRole(container, 'alert')).toHaveLength(1);
  await type(container, label, 'a');
  expect(byRole(container, 'alert')).toHaveLength(0);
});

test('сеанс истёк: «Войдите снова», прежнее сообщение снизу убрано', async () => {
  setSession(true);
  const container = await open('', '');
  expect(byText(container, AGAIN)).toHaveLength(1);
  expect(mockHide).toHaveBeenCalledTimes(1);
  await type(container, 'Логин', 'anna');
  expect(byText(container, AGAIN)).toHaveLength(0);
});

test('сеанс истёк, пароль неверный: остаётся одна ошибка, про пароль', async () => {
  setSession(true);
  sendLogin.mockRejectedValueOnce(new ApiError(401, 'unauthorized'));
  const container = await open();
  await press(button(container));
  expect(byRole(container, 'alert')).toHaveLength(1);
  expect(byText(container, WRONG)).toHaveLength(1);
});

test('новая отправка убирает прежнюю ошибку сразу', async () => {
  sendLogin.mockRejectedValueOnce(new NoResponseError('network', null));
  const container = await open();
  await press(button(container));
  expect(byText(container, OFFLINE)).toHaveLength(1);
  sendLogin.mockReturnValueOnce(new Promise(() => {}));
  await press(button(container));
  expect(byRole(container, 'alert')).toHaveLength(0);
});

test('сервер долго молчит: сообщение над кнопкой, с ответом исчезает', async () => {
  jest.useFakeTimers();
  const done = trackRequest();
  const answer = deferred<LoginResponse>();
  sendLogin.mockReturnValueOnce(answer.promise);
  const container = await open();
  await act(async () => jest.advanceTimersByTime(SLOW_AFTER_MS));
  expect(byText(container, WAKING)).toHaveLength(0);
  await act(async () => button(container).props.onClick({ nativeEvent: {} }));
  expect(byText(container, WAKING)).toHaveLength(1);
  done();
  await act(async () => answer.reject(new NoResponseError('network', null)));
  expect(byText(container, WAKING)).toHaveLength(0);
  expect(byText(container, OFFLINE)).toHaveLength(1);
  jest.useRealTimers();
});

test('пароль и ошибка в консоль не попадают', async () => {
  const methods = ['log', 'info', 'debug', 'warn', 'error'] as const;
  const spies = methods.map((name) => jest.spyOn(console, name).mockImplementation(() => {}));
  sendLogin.mockRejectedValueOnce(new ApiError(401, 'unauthorized'));
  const container = await open('anna', 'wrong-secret');
  await press(button(container));
  const printed = spies.flatMap((spy) => spy.mock.calls);
  spies.forEach((spy) => spy.mockRestore());
  expect(printed).toEqual([]);
});

test('нет сети: значения на месте, можно повторить', async () => {
  sendLogin.mockRejectedValueOnce(new NoResponseError('network', null));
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
