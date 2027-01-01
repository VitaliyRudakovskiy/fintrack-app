import { useState, type ReactNode } from 'react';
import { Text, useColorScheme } from 'react-native';
import type { TestInstance } from 'test-renderer';

import {
  LayerStack,
  MoneyLayer,
  useLayerColors,
  type LayerTone,
} from '@/components/ui/MoneyLayer';
import { contrastRatio } from '@/lib/contrast';
import { palettes, type ColorName } from '@/theme/colors';
import { byRole, byText, flatStyle, press, pressIn, renderUI } from '@/test-utils/render';

const deviceScheme = jest.mocked(useColorScheme);

afterEach(() => {
  deviceScheme.mockReturnValue('light');
});

// Выписано из спецификации отдельно, чтобы ошибка в таблице тонов роняла тест.
const COLORS: [LayerTone, ColorName, ColorName, ColorName, ColorName][] = [
  ['personal', 'personal', 'on-personal', 'on-personal-2', 'personal-tint'],
  ['savings', 'savings', 'on-savings', 'on-savings-2', 'savings-tint'],
  ['goal', 'goal', 'on-goal', 'on-goal-2', 'goal-tint'],
  ['surface', 'surface', 'ink', 'ink-2', 'surface-2'],
  ['surface2', 'surface-2', 'ink', 'ink-2', 'surface'],
];

let used: ReturnType<typeof useLayerColors>;
function Probe({ tone }: { tone: LayerTone }) {
  const colors = useLayerColors(tone);
  return <Text ref={() => void (used = colors)}>{tone}</Text>;
}

const layerOf = (container: TestInstance, text: string) => {
  let node: TestInstance | null = byText(container, text)[0];
  while (node && !flatStyle(node)?.backgroundColor) node = node.parent;
  return node!;
};
const styleOf = (container: TestInstance, text: string) => flatStyle(layerOf(container, text));

describe.each(['light', 'dark'] as const)('схема %s', (scheme) => {
  test.each(COLORS)('%s: цвета и контраст', async (tone, background, text, secondary, plate) => {
    deviceScheme.mockReturnValue(scheme);
    const { container } = await renderUI(
      <MoneyLayer tone={tone}>
        <Probe tone={tone} />
      </MoneyLayer>,
    );
    expect(used).toEqual({
      background,
      text,
      textSecondary: secondary,
      plate,
      ...(tone === 'goal' ? { line: 'goal-line' } : undefined),
    });
    const palette = palettes[scheme];
    expect(styleOf(container, tone).backgroundColor).toBe(palette[background]);
    expect(contrastRatio(palette[text], palette[background])).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(palette[secondary], palette[background])).toBeGreaterThanOrEqual(4.5);
  });
});

const layer = (tone: LayerTone) => (
  <MoneyLayer tone={tone}>
    <Text>{tone}</Text>
  </MoneyLayer>
);

test('одиночный слой: скругление сверху, нахлёст по просьбе', async () => {
  const { container, rerender } = await renderUI(layer('savings'));
  const style = styleOf(container, 'savings');
  expect(style).toMatchObject({ borderTopLeftRadius: 28, borderTopRightRadius: 28 });
  expect(style).not.toHaveProperty('marginTop');
  expect(style).not.toHaveProperty('paddingBottom');
  expect(style).not.toHaveProperty('borderBottomLeftRadius');
  await rerender(
    <MoneyLayer tone="savings" overlap>
      <Text>savings</Text>
    </MoneyLayer>,
  );
  expect(styleOf(container, 'savings').marginTop).toBe(-28);
});

describe('LayerStack', () => {
  const place = (container: TestInstance, text: string) => {
    const style = styleOf(container, text);
    return [
      style.borderTopLeftRadius ?? 0,
      style.marginTop ?? 0,
      style.paddingBottom ?? 0,
      style.borderBottomLeftRadius ?? 0,
      style.flexGrow ?? 0,
    ];
  };

  test('нахлёст у всех, кроме первого, запас у всех, кроме последнего', async () => {
    const { container } = await renderUI(
      <LayerStack>
        {layer('personal')}
        {layer('savings')}
        {layer('surface')}
      </LayerStack>,
    );
    expect(place(container, 'personal')).toEqual([0, 0, 28, 0, 0]);
    expect(place(container, 'savings')).toEqual([28, -28, 28, 0, 0]);
    expect(place(container, 'surface')).toEqual([28, -28, 0, 0, 0]);
  });

  test('отсутствующие слои места не занимают', async () => {
    const hidden = false as boolean;
    const { container } = await renderUI(
      <LayerStack>
        {null}
        {layer('personal')}
        {hidden && layer('savings')}
        {layer('goal')}
        {null}
      </LayerStack>,
    );
    expect(place(container, 'personal')).toEqual([0, 0, 28, 0, 0]);
    expect(place(container, 'goal')).toEqual([28, -28, 0, 0, 0]);
  });

  test('появление слоя не сбрасывает состояние соседей', async () => {
    let created = 0;
    function Stateful() {
      const [id] = useState(() => (created += 1));
      return layer(id % 2 ? 'goal' : 'surface');
    }
    const stack = (withSavings: boolean) => (
      <LayerStack>
        {layer('personal')}
        {withSavings && layer('savings')}
        <Stateful />
      </LayerStack>
    );
    const { container, rerender } = await renderUI(stack(false));
    await rerender(stack(true));
    expect(byText(container, 'savings')).toHaveLength(1);
    await rerender(stack(false));
    expect(created).toBe(1);
  });

  test('скругление краёв и растягивание последнего', async () => {
    const { container } = await renderUI(
      <LayerStack roundedTop roundedBottom fill>
        {layer('personal')}
        {layer('savings')}
      </LayerStack>,
    );
    expect(place(container, 'personal')).toEqual([28, 0, 28, 0, 0]);
    expect(place(container, 'savings')).toEqual([28, -28, 0, 28, 1]);
    expect(flatStyle(container.children[0] as TestInstance).flexGrow).toBe(1);
  });

  test('слой внутри обёртки получает своё место, слой внутри слоя нет', async () => {
    const Wrapper = ({ children }: { children: ReactNode }) => (
      <MoneyLayer tone="savings">{children}</MoneyLayer>
    );
    const { container } = await renderUI(
      <LayerStack>
        {layer('personal')}
        <Wrapper>
          <Text>savings</Text>
          {layer('goal')}
        </Wrapper>
      </LayerStack>,
    );
    expect(place(container, 'savings')).toEqual([28, -28, 0, 0, 0]);
    expect(place(container, 'goal')).toEqual([28, 0, 0, 0, 0]);
  });
});

test('нажимаемый: кнопка с подписью, бледнеет содержимое, а не фон', async () => {
  jest.useFakeTimers();
  try {
    const onPress = jest.fn();
    const { container, rerender } = await renderUI(layer('goal'));
    expect(byRole(container, 'button')).toHaveLength(0);
    expect(container.queryAll((node) => 'onClick' in node.props)).toHaveLength(0);

    await rerender(
      <MoneyLayer tone="goal" onPress={onPress} accessibilityLabel="3 цели">
        <Text>goal</Text>
      </MoneyLayer>,
    );
    const [button] = byRole(container, 'button');
    expect(button.props.accessibilityLabel).toBe('3 цели');
    await press(button);
    expect(onPress).toHaveBeenCalledTimes(1);

    await pressIn(button);
    expect(flatStyle(button)).toMatchObject({ backgroundColor: '#BBD3E8' });
    expect(flatStyle(button).opacity).toBeUndefined();
    expect(flatStyle(button.children[0] as TestInstance).opacity).toBe(0.7);
  } finally {
    jest.useRealTimers();
  }
});
