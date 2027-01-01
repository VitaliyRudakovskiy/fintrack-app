import { useIsFocused } from 'expo-router';
import { act, type ComponentProps } from 'react';
import { Text } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TestInstance } from 'test-renderer';

import { BottomSheet } from '@/components/ui/BottomSheet';
import * as gestureStyleWeb from '@/components/ui/gestureStyle.web';
import { byRole, byText, flatStyle, press, renderUI, swipe } from '@/test-utils/render';

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return { ...actual, __esModule: true, useReducedMotion: jest.fn(() => false) };
});

jest.mock('expo-router', () => ({ useIsFocused: jest.fn(() => true) }));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: jest.fn(() => ({ top: 0, right: 0, bottom: 0, left: 0 })),
}));

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(() => ({ width: 360, height: 640, scale: 2, fontScale: 1 })),
}));

const onClose = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
  onClose.mockClear();
});

afterEach(() => {
  jest.useRealTimers();
});

const sheet = (props: Partial<ComponentProps<typeof BottomSheet>> = {}) => (
  <BottomSheet visible title="Фильтры" onClose={onClose} {...props}>
    <Text>Содержимое</Text>
  </BottomSheet>
);

const byId = (container: TestInstance, testID: string) =>
  container.queryAll((node) => node.props.testID === testID)[0];
const modal = (container: TestInstance) =>
  container.queryAll((node) => 'onRequestClose' in node.props)[0];
const closeButton = (container: TestInstance) => byRole(container, 'button')[0];
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

/** Сдвиг панели: доля её высоты и пиксели от пальца. */
const shift = (container: TestInstance) =>
  byId(container, 'sheet-panel').props.jestAnimatedStyle.value.transform.map(
    ({ translateY }: { translateY: string | number }) => translateY,
  );

test('закрытая ничего не рисует', async () => {
  const { container } = await renderUI(sheet({ visible: false }));
  expect(container.children).toHaveLength(0);
});

test('уход с экрана просит закрыть открытую панель один раз', async () => {
  const { rerender } = await renderUI(sheet());
  expect(onClose).not.toHaveBeenCalled();
  jest.mocked(useIsFocused).mockReturnValue(false);
  await rerender(sheet());
  await rerender(sheet());
  await rerender(sheet({ visible: false }));
  jest.mocked(useIsFocused).mockReturnValue(true);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('заголовок, содержимое и footer на месте, footer вне прокрутки', async () => {
  const { container } = await renderUI(sheet({ footer: <Text>Показать</Text> }));
  expect(flatStyle(byText(container, 'Фильтры')[0])).toMatchObject({ fontSize: 24 });
  expect(modal(container).props['aria-label']).toBe('Фильтры');

  const [scroll] = container.queryAll((node) => node.type === 'RCTScrollView');
  expect(byText(scroll, 'Содержимое')).toHaveLength(1);
  expect(byText(scroll, 'Показать')).toHaveLength(0);
  expect(byText(container, 'Показать')).toHaveLength(1);
});

test('размеры из макета, высота не больше 90% экрана', async () => {
  const { container } = await renderUI(sheet());
  expect(flatStyle(byId(container, 'sheet-panel'))).toMatchObject({
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: 576,
    maxWidth: 480,
    paddingTop: 14,
    paddingBottom: 34,
    gap: 14,
  });
  expect(flatStyle(byId(container, 'sheet-scrim')).backgroundColor).toBe('#0E1412B3');
  expect(flatStyle(byId(container, 'sheet-header'))).toMatchObject({ minHeight: 44 });
});

test('нижний отступ не меньше выреза экрана', async () => {
  jest.mocked(useSafeAreaInsets).mockReturnValue({ top: 0, right: 0, bottom: 48, left: 0 });
  const { container } = await renderUI(sheet());
  expect(flatStyle(byId(container, 'sheet-panel')).paddingBottom).toBe(48);
  jest.mocked(useSafeAreaInsets).mockReturnValue({ top: 0, right: 0, bottom: 0, left: 0 });
});

describe('закрытие', () => {
  const ways: [string, (container: TestInstance) => Promise<unknown>][] = [
    ['крестик', (container) => press(closeButton(container))],
    [
      'фон',
      (container) => act(async () => byId(container, 'sheet-scrim').props.onResponderRelease()),
    ],
    ['Escape и «Назад»', (container) => act(async () => modal(container).props.onRequestClose())],
    ['долгая протяжка', (container) => swipe(byId(container, 'sheet-header'), { dy: 81 })],
    ['смахивание', (container) => swipe(byId(container, 'sheet-header'), { dy: 60, ms: 50 })],
  ];

  test.each(ways)('%s: один вызов onClose, пока закрывается, вызовов нет', async (_name, close) => {
    const { container, rerender } = await renderUI(sheet());
    await wait(300);
    await close(container);
    expect(onClose).toHaveBeenCalledTimes(1);

    await rerender(sheet({ visible: false }));
    await close(container);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('панель размонтируется после анимации', async () => {
    const { container, rerender } = await renderUI(sheet());
    await wait(300);
    expect(shift(container)).toEqual(['0%', 0]);

    await rerender(sheet({ visible: false }));
    await wait(100);
    expect(byText(container, 'Фильтры')).toHaveLength(1);
    await wait(200);
    expect(container.children).toHaveLength(0);
  });

  test('открытая снова посреди закрытия остаётся', async () => {
    const { container, rerender } = await renderUI(sheet());
    await wait(300);
    await rerender(sheet({ visible: false }));
    await wait(100);
    await rerender(sheet());
    await wait(1000);
    expect(shift(container)).toEqual(['0%', 0]);
  });
});

test('пока панель уходит, она не ловит нажатия', async () => {
  const { container, rerender } = await renderUI(sheet());
  const root = () => byId(container, 'sheet-panel').parent!;
  expect(flatStyle(root()).pointerEvents).toBe('auto');
  await rerender(sheet({ visible: false }));
  expect(flatStyle(root()).pointerEvents).toBe('none');
});

test('без анимаций панель на месте с первого кадра', async () => {
  const first = async () => {
    const { container } = await renderUI(sheet());
    const { opacity } = byId(container, 'sheet-scrim').props.jestAnimatedStyle.value;
    return [shift(container)[0], opacity];
  };
  expect(await first()).toEqual(['100%', 0]);
  jest.mocked(useReducedMotion).mockReturnValue(true);
  try {
    expect(await first()).toEqual(['0%', 1]);
  } finally {
    jest.mocked(useReducedMotion).mockReturnValue(false);
  }
});

test('первым фокус получает заголовок, а не крестик', async () => {
  const { container } = await renderUI(sheet());
  const title = byId(container, 'sheet-title');
  expect(byText(title, 'Фильтры')).toHaveLength(1);
  expect(title.props.tabIndex).toBe(-1);
  expect(byId(container, 'sheet-header').children[0] === title).toBe(true);
});

describe('протяжка шапки', () => {
  test('панель идёт за пальцем вниз, выше своего места не поднимается', async () => {
    const { container } = await renderUI(sheet());
    await wait(300);
    const header = byId(container, 'sheet-header');
    await swipe(header, { dy: 60, held: true });
    await wait(20);
    expect(shift(container)).toEqual(['0%', 60]);
    await swipe(header, { via: { dy: 60 }, dy: -40, held: true });
    await wait(20);
    expect(shift(container)).toEqual(['0%', 0]);
  });

  test.each([
    ['короткая вниз', { dy: 79 }, true],
    ['прерванная системой', { dy: 200, interrupted: true }, true],
    ['вверх', { dy: -200 }, false],
    ['вбок', { dx: 200, dy: 20 }, false],
  ])('%s не закрывает, панель возвращается', async (_name, path, taken) => {
    const { container } = await renderUI(sheet());
    await wait(300);
    expect(await swipe(byId(container, 'sheet-header'), path)).toBe(taken);
    expect(onClose).not.toHaveBeenCalled();
    await wait(1000);
    expect(shift(container)).toEqual(['0%', 0]);
  });

  test('если родитель не закрыл, панель возвращается', async () => {
    const { container } = await renderUI(sheet());
    await wait(300);
    await swipe(byId(container, 'sheet-header'), { dy: 200 });
    expect(onClose).toHaveBeenCalledTimes(1);
    await wait(1000);
    expect(shift(container)).toEqual(['0%', 0]);
  });

  test('click на крестике после протяжки не считается, следующий считается', async () => {
    const { container } = await renderUI(sheet());
    await wait(300);
    const header = byId(container, 'sheet-header');
    await swipe(header, { dy: 40 });
    await press(closeButton(container));
    expect(onClose).not.toHaveBeenCalled();
    await wait(1);
    await press(closeButton(container));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

test('в вебе браузер не забирает протяжку и не прокручивает фон', () => {
  expect(gestureStyleWeb.dragAreaStyle).toMatchObject({ touchAction: 'none' });
  expect(gestureStyleWeb.containedScrollStyle).toEqual({ overscrollBehavior: 'contain' });
});
