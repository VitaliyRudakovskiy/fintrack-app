import { act, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { createRoot, type TestInstance } from 'test-renderer';

import { FontsLoadedContext } from '@/theme/fonts';
import { ThemeProvider } from '@/theme/ThemeProvider';

export async function renderUI(element: ReactNode) {
  const root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
  const render = (next: ReactNode) =>
    act(async () => {
      root.render(
        <ThemeProvider>
          <FontsLoadedContext value>{next}</FontsLoadedContext>
        </ThemeProvider>,
      );
    });
  await render(element);

  return { container: root.container, rerender: render };
}

export const byText = (container: TestInstance, text: string) =>
  container.queryAll((node) => node.children.includes(text));

export const byRole = (container: TestInstance, role: string) =>
  container.queryAll((node) => node.props.accessibilityRole === role || node.props.role === role);

export const flatStyle = (node: TestInstance) => StyleSheet.flatten(node.props.style);

/** Нажатие на host-узел: Pressable сам решает, вызывать ли onPress. */
export const press = (node: TestInstance) =>
  act(async () => node.props.onClick({ nativeEvent: {} }));

const touch = () => ({
  persist: () => {},
  currentTarget: { measure: () => {} },
  nativeEvent: { pageX: 0, pageY: 0 },
});

/** Палец на экране: без pressOut остаются нажатое состояние и таймер долгого нажатия. */
export const pressIn = (node: TestInstance) =>
  act(async () => node.props.onResponderGrant(touch()));

export const pressOut = (node: TestInstance) =>
  act(async () => node.props.onResponderRelease(touch()));

type Swipe = {
  dx?: number;
  dy?: number;
  /** За сколько мс палец прошёл этот путь. */
  ms?: number;
  /** Система забрала жест, отпускания нет. */
  interrupted?: boolean;
};

/** Протяжка через PanResponder узла; false, если узел её не взял. */
export async function swipe(
  node: TestInstance,
  { dx = 0, dy = 0, ms = 1000, interrupted = false }: Swipe,
): Promise<boolean> {
  const STEPS = 10;
  // PanResponder берёт координаты отсюда, а не из nativeEvent.
  const event = (step: number) => {
    const at = (index: number) => ({
      x: 100 + (dx * index) / STEPS,
      y: 100 + (dy * index) / STEPS,
      time: 1 + (ms * index) / STEPS,
    });
    const [start, previous, current] = [at(0), at(Math.max(0, step - 1)), at(step)];
    return {
      nativeEvent: { touches: [{}] },
      touchHistory: {
        numberActiveTouches: 1,
        indexOfSingleActiveTouch: 0,
        mostRecentTimeStamp: current.time,
        touchBank: [
          {
            touchActive: true,
            startPageX: start.x,
            startPageY: start.y,
            startTimeStamp: start.time,
            previousPageX: previous.x,
            previousPageY: previous.y,
            previousTimeStamp: previous.time,
            currentPageX: current.x,
            currentPageY: current.y,
            currentTimeStamp: current.time,
          },
        ],
      },
    };
  };

  const pan = node.props;
  let taken = false;
  await act(async () => {
    pan.onStartShouldSetResponderCapture(event(0));
    for (let step = 1; step <= STEPS; step += 1) {
      if (taken) {
        pan.onResponderMove(event(step));
      } else {
        pan.onMoveShouldSetResponderCapture(event(step));
        taken = pan.onMoveShouldSetResponder(event(step));
        if (taken) pan.onResponderGrant(event(step));
      }
    }
    if (taken && interrupted) pan.onResponderTerminate(event(STEPS));
    else if (taken) pan.onResponderRelease(event(STEPS));
  });
  return taken;
}
