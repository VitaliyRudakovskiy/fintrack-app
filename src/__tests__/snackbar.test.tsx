import { useFocusEffect } from 'expo-router';
import { act, useEffect as mockUseEffect, type ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { SnackbarProvider, useSnackbar, useSnackbarOffset } from '@/components/ui/Snackbar';
import * as timingWeb from '@/components/ui/snackbarTiming.web';
import { byRole, byText, flatStyle, press, renderUI, swipe } from '@/test-utils/render';

jest.mock('expo-router', () => ({ useFocusEffect: jest.fn((effect) => mockUseEffect(effect)) }));

const INSET = 16;
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: INSET, left: 0 }),
}));

const screenReader = jest.mocked(AccessibilityInfo.isScreenReaderEnabled);
const recommended = jest.mocked(AccessibilityInfo.getRecommendedTimeoutMillis);

let api: ReturnType<typeof useSnackbar>;
function Probe() {
  const snackbar = useSnackbar();
  mockUseEffect(() => {
    api = snackbar;
  }, [snackbar]);
  return null;
}

function Menu({ height }: { height: number }) {
  useSnackbarOffset(height);
  return null;
}

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
  screenReader.mockImplementation(async () => false);
  recommended.mockImplementation(async (ms) => ms);
});

/** Появление и скрытие с запасом. */
const ANIMATION = 300;

const app = (children: ReactNode = null) => (
  <SnackbarProvider>
    <Probe />
    {children}
  </SnackbarProvider>
);
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const show = (options: Partial<Parameters<typeof api.show>[0]> = {}) =>
  act(async () => api.show({ message: 'Расход записан', tone: 'success', ...options }));
const message = (container: TestInstance) =>
  container.queryAll((node) => node.props.testID === 'snackbar')[0];
const action = (container: TestInstance) => byRole(container, 'button')[0];
/** Сообщение ещё не начало исчезать. */
const staying = (container: TestInstance) =>
  message(container) !== undefined && flatStyle(message(container)).pointerEvents === 'auto';

test('вне провайдера бросает понятную ошибку', async () => {
  const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
  await expect(renderUI(<Probe />)).rejects.toThrow('useSnackbar вызван вне SnackbarProvider');
  errors.mockRestore();
});

test('вид из макета, текст внутри постоянной области озвучивания', async () => {
  const { container } = await renderUI(app());
  const [region] = byRole(container, 'status');
  expect(region.props['aria-live'] ?? region.props.accessibilityLiveRegion).toBe('polite');
  expect(message(container) === undefined).toBe(true);

  await show({ actionLabel: 'Отменить', onAction: jest.fn() });
  expect(byRole(container, 'status')[0] === region).toBe(true);
  expect(byText(region, 'Расход записан')).toHaveLength(1);
  expect(flatStyle(message(container))).toMatchObject({
    minHeight: 54,
    maxWidth: 480,
    borderRadius: 16,
    paddingHorizontal: 16,
    gap: 10,
    backgroundColor: '#14211D',
  });
  expect(flatStyle(byText(container, 'Отменить')[0])).toMatchObject({
    color: '#8CD1B2',
    fontSize: 15,
  });
  expect(flatStyle(action(container))).toMatchObject({ minWidth: 44, minHeight: 44 });
});

test.each([
  ['success', 'check-circle', '#8CD1B2'],
  ['error', 'warning-circle', '#FFFFFF'],
] as const)('%s: значок %s', async (tone, icon, color) => {
  const { container } = await renderUI(app());
  await show({ tone });
  const [glyph] = container.queryAll(
    (node) => node.props.testID === `phosphor-react-native-${icon}-fill`,
  );
  expect(glyph.props).toMatchObject({ width: 22, color });
});

describe('срок показа', () => {
  test('6 секунд, не меньше', async () => {
    const { container } = await renderUI(app());
    await show();
    await wait(5999);
    expect(staying(container)).toBe(true);
    await wait(1);
    expect(staying(container)).toBe(false);
    await wait(ANIMATION);
    expect(message(container) === undefined).toBe(true);
  });

  test.each([
    [6000, 15000],
    [20000, 20000],
  ])('с озвучиванием при совете системы %d мс: %d', async (advice, expected) => {
    screenReader.mockResolvedValue(true);
    recommended.mockResolvedValue(advice);
    const { container } = await renderUI(app());
    await show();
    await wait(expected - 1);
    expect(staying(container)).toBe(true);
    await wait(1);
    expect(staying(container)).toBe(false);
  });

  test('система не ответила про озвучивание: сообщение всё равно исчезает', async () => {
    screenReader.mockRejectedValue(new Error('нет ответа'));
    const { container } = await renderUI(app());
    await show();
    await wait(6000);
    expect(staying(container)).toBe(false);
  });

  test('новое сообщение заменяет прежнее и видно полный срок', async () => {
    const { container } = await renderUI(app());
    await show();
    await wait(5000);
    await show({ message: 'Операция отменена' });
    expect(byText(container, 'Расход записан')).toHaveLength(0);
    await wait(5999);
    expect(byText(container, 'Операция отменена')).toHaveLength(1);
    expect(staying(container)).toBe(true);
    await wait(1);
    expect(staying(container)).toBe(false);
  });

  test('hide скрывает сразу, а новое поверх уходящего остаётся', async () => {
    const { container } = await renderUI(app());
    await show();
    await act(async () => api.hide());
    expect(staying(container)).toBe(false);
    await show({ message: 'Операция отменена' });
    await wait(ANIMATION);
    expect(staying(container)).toBe(true);
  });
});

describe('действие', () => {
  function deferred() {
    let resolve = () => {};
    let reject = () => {};
    const promise = new Promise<void>((done, fail) => {
      resolve = done;
      reject = () => fail(new Error('отказ'));
    });
    return { promise, resolve: () => act(async () => resolve()), reject: () => act(async () => reject()) };
  }

  const pressTwice = (container: TestInstance) =>
    act(async () => {
      const { onClick } = action(container).props;
      onClick({ nativeEvent: {} });
      onClick({ nativeEvent: {} });
    });

  test('без onAction кнопки нет', async () => {
    const { container } = await renderUI(app());
    await show({ actionLabel: 'Отменить' });
    expect(byRole(container, 'button')).toHaveLength(0);
  });

  test('обычное: вызывается один раз и скрывает сообщение', async () => {
    const onAction = jest.fn();
    const { container } = await renderUI(app());
    await show({ actionLabel: 'Отменить', onAction });
    await pressTwice(container);
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(staying(container)).toBe(false);
  });

  test('долгое: ждёт без срока, второй раз не вызывается, после успеха скрывается', async () => {
    const work = deferred();
    const onAction = jest.fn(() => work.promise);
    const { container } = await renderUI(app());
    await show({ actionLabel: 'Отменить', onAction });
    await wait(5000);
    await pressTwice(container);
    await press(action(container));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(action(container).props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    // Настоящий disabled в вебе снял бы фокус.
    expect(action(container).props.onStartShouldSetResponder()).toBe(true);
    expect(byText(container, 'Отменить')).toHaveLength(1);

    await wait(60000);
    expect(staying(container)).toBe(true);
    expect(await swipe(message(container), { dy: 100 })).toBe(false);

    await work.resolve();
    expect(staying(container)).toBe(false);
  });

  test('отказ: сообщение остаётся, действие доступно, срок заново', async () => {
    const work = deferred();
    const onAction = jest.fn(() => work.promise);
    const { container } = await renderUI(app());
    await show({ actionLabel: 'Отменить', onAction });
    await press(action(container));
    await wait(10000);
    await work.reject();
    expect(action(container).props.accessibilityState).toMatchObject({ busy: false, disabled: false });
    await wait(5999);
    expect(staying(container)).toBe(true);
    await press(action(container));
    expect(onAction).toHaveBeenCalledTimes(2);
  });

  test.each(['resolve', 'reject'] as const)(
    'итог старого действия (%s) не трогает новое сообщение',
    async (outcome) => {
      const work = deferred();
      const { container } = await renderUI(app());
      await show({ actionLabel: 'Отменить', onAction: () => work.promise });
      await press(action(container));
      await show({ message: 'Операция отменена' });
      await work[outcome]();
      await wait(ANIMATION);
      expect(byText(container, 'Операция отменена')).toHaveLength(1);
      expect(staying(container)).toBe(true);
    },
  );

  test('исключение в onAction не лишает кнопку нажатий', async () => {
    const onAction = jest.fn().mockImplementationOnce(() => {
      throw new Error('сбой');
    });
    const { container } = await renderUI(app());
    await show({ actionLabel: 'Отменить', onAction });
    await expect(press(action(container))).rejects.toThrow('сбой');
    await press(action(container));
    expect(onAction).toHaveBeenCalledTimes(2);
  });

  test('ответ про озвучивание, пришедший после нажатия, отсчёт не запускает', async () => {
    let answer = (_enabled: boolean) => {};
    screenReader.mockImplementation(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    const { container } = await renderUI(app());
    await show({ actionLabel: 'Отменить', onAction: () => deferred().promise });
    await press(action(container));
    await act(async () => answer(false));
    await wait(60000);
    expect(staying(container)).toBe(true);
  });

  test('действие само показывает следующее сообщение', async () => {
    const { container } = await renderUI(app());
    await show({
      actionLabel: 'Отменить',
      onAction: () => api.show({ message: 'Операция отменена', tone: 'success' }),
    });
    await press(action(container));
    await wait(ANIMATION);
    expect(byText(container, 'Операция отменена')).toHaveLength(1);
    expect(staying(container)).toBe(true);
  });
});

describe('жест', () => {
  test.each([
    ['вниз', { dy: 41 }],
    ['быстро вниз на 30', { dy: 30, ms: 40 }],
    ['влево', { dx: -100 }],
    ['вправо', { dx: 100 }],
  ])('%s скрывает и не нажимает кнопку под пальцем', async (_name, path) => {
    const onAction = jest.fn();
    const { container } = await renderUI(app());
    await show({ actionLabel: 'Отменить', onAction });
    const { onClick } = action(container).props;
    await swipe(message(container), path);
    await act(async () => onClick({ nativeEvent: {} }));
    expect(staying(container)).toBe(false);
    expect(onAction).not.toHaveBeenCalled();
  });

  test('короткая протяжка возвращает на место', async () => {
    const { container } = await renderUI(app());
    await show();
    await wait(ANIMATION);
    await swipe(message(container), { dx: 39, dy: 39 });
    expect(staying(container)).toBe(true);
    await wait(1000);
    expect(message(container).props.jestAnimatedStyle.value).toEqual({
      opacity: 1,
      transform: [{ translateX: 0 }, { translateY: 0 }],
    });
  });

  test('вверх не тянется', async () => {
    const { container } = await renderUI(app());
    await show();
    expect(await swipe(message(container), { dy: -100 })).toBe(false);
  });
});

test('над меню и без него зазор 12', async () => {
  const { container, rerender } = await renderUI(app(<Menu height={84} />));
  await show();
  expect(jest.mocked(useFocusEffect)).toHaveBeenCalled();
  expect(flatStyle(message(container)).marginBottom).toBe(96);

  // Новый экран получает фокус раньше, чем его теряет прежний.
  await rerender(
    app(
      <>
        <Menu height={84} />
        <Menu key="next" height={60} />
      </>,
    ),
  );
  expect(flatStyle(message(container)).marginBottom).toBe(72);

  await rerender(app());
  expect(flatStyle(message(container)).marginBottom).toBe(INSET + 12);
});

describe('веб', () => {
  let hold: ReturnType<typeof timingWeb.useHold>;
  function HoldProbe() {
    const current = timingWeb.useHold();
    mockUseEffect(() => {
      hold = current;
    });
    return null;
  }

  test('срок 6 секунд', async () => {
    expect(await timingWeb.showTime()).toBe(6000);
  });

  test('отсчёт держат курсор мыши и фокус, но не касание', async () => {
    await renderUI(<HoldProbe />);
    const { onPointerEnter, onPointerLeave, onPointerDown, onFocus, onBlur } = hold.holdProps;
    const enter = (pointerType: string) =>
      act(async () => onPointerEnter({ nativeEvent: { pointerType } }));

    await enter('touch');
    expect(hold.held).toBe(false);
    await enter('mouse');
    expect(hold.held).toBe(true);
    await act(async () => onFocus({ timeStamp: 1000 }));
    await act(async () => onPointerLeave());
    expect(hold.held).toBe(true);
    await act(async () => onBlur());
    expect(hold.held).toBe(false);

    // Фокус от нажатия не считается, следующий с клавиатуры считается.
    await act(async () => onPointerDown({ timeStamp: 5000 }));
    await act(async () => onFocus({ timeStamp: 5300 }));
    expect(hold.held).toBe(false);
    await act(async () => onFocus({ timeStamp: 9000 }));
    expect(hold.held).toBe(true);
  });
});
