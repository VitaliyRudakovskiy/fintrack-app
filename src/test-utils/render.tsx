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
