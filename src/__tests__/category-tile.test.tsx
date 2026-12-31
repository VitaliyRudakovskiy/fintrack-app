import { act, type ComponentProps } from 'react';
import { useColorScheme } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { CategoryTile, TileGrid } from '@/components/ui/CategoryTile';
import { byRole, byText, flatStyle, press, pressIn, pressOut, renderUI } from '@/test-utils/render';

const deviceScheme = jest.mocked(useColorScheme);
const onPress = jest.fn();

beforeEach(() => {
  onPress.mockClear();
});

afterEach(() => {
  deviceScheme.mockReturnValue('light');
});

const tile = (props: Partial<ComponentProps<typeof CategoryTile>> = {}) => (
  <CategoryTile name="Продукты" icon="shopping-cart" color="#26704A" onPress={onPress} {...props} />
);

const button = (container: TestInstance) => byRole(container, 'button')[0];

function look(container: TestInstance) {
  const [glyph] = container.queryAll((node) =>
    String(node.props.testID).startsWith('phosphor-react-native-'),
  );
  const plate = glyph.parent?.parent;
  if (!plate) throw new Error('у значка нет плитки');
  const text = flatStyle(byText(container, 'Продукты')[0]);
  return {
    plate: flatStyle(plate).backgroundColor,
    icon: glyph.props.testID.replace('phosphor-react-native-', ''),
    iconColor: glyph.props.color,
    font: text.fontFamily,
    color: text.color,
  };
}

test.each([
  ['light', '#E7ECE9', '#26704A', '#FFFFFF', '#4F5E58', '#14211D'],
  ['dark', '#25302B', '#77C79C', '#18201D', '#A9B7B0', '#ECF2EF'],
] as const)(
  'обычная и выбранная в схеме %s',
  async (scheme, plate, category, surface, ink2, ink) => {
    deviceScheme.mockReturnValue(scheme);
    const { container, rerender } = await renderUI(tile());
    expect(look(container)).toEqual({
      plate,
      icon: 'shopping-cart-regular',
      iconColor: category,
      font: 'GolosText_500Medium',
      color: ink2,
    });
    await rerender(tile({ selected: true }));
    expect(look(container)).toEqual({
      plate: category,
      icon: 'shopping-cart-fill',
      iconColor: surface,
      font: 'GolosText_600SemiBold',
      color: ink,
    });
  },
);

test.each([
  ['light', '#4F5E58'],
  ['dark', '#A9B7B0'],
] as const)('без значка и цвета в схеме %s', async (scheme, color) => {
  deviceScheme.mockReturnValue(scheme);
  const { container } = await renderUI(tile({ icon: null, color: null }));
  expect(look(container)).toMatchObject({ icon: 'dots-three-outline-regular', iconColor: color });
});

test('имя полное, выбор объявляется, название в одну строку', async () => {
  const { container, rerender } = await renderUI(tile());
  expect(button(container).props).toMatchObject({
    accessibilityLabel: 'Продукты',
    accessibilityState: { selected: false },
  });
  expect(byText(container, 'Продукты')[0].props).toMatchObject({
    numberOfLines: 1,
    maxFontSizeMultiplier: 1.3,
  });
  await rerender(tile({ selected: true }));
  expect(button(container).props.accessibilityState).toMatchObject({ selected: true });
});

test('нажатие срабатывает, а у неактивной нет', async () => {
  const { container, rerender } = await renderUI(tile());
  await press(button(container));
  expect(onPress).toHaveBeenCalledTimes(1);
  await rerender(tile({ disabled: true }));
  await press(button(container));
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(flatStyle(button(container)).opacity).toBe(0.4);
});

describe('TileGrid', () => {
  const grid = (count: number, rows?: 1 | 2) => (
    <TileGrid rows={rows}>
      {Array.from({ length: count }, (_, index) => (
        <CategoryTile key={index} name={`Категория ${index}`} onPress={onPress} />
      ))}
    </TileGrid>
  );
  const shape = (container: TestInstance) => {
    const root = container.children[0] as TestInstance;
    expect(flatStyle(root).gap).toBe(10);
    return (root.children as TestInstance[]).map((row) => {
      expect(flatStyle(row)).toMatchObject({ flexDirection: 'row', gap: 10 });
      return [row.children.length, byRole(row, 'button').length];
    });
  };

  test.each([
    [10, undefined, [[4, 4], [4, 4]]],
    [10, 2, [[4, 4], [4, 4]]],
    [10, 1, [[4, 4]]],
    [6, 2, [[4, 4], [4, 2]]],
    [3, 2, [[4, 3]]],
  ] as const)('%d плиток, rows %s', async (count, rows, expected) => {
    const { container } = await renderUI(grid(count, rows));
    expect(shape(container)).toEqual(expected);
  });
});

test('CategoryTile бледнеет под пальцем', async () => {
  jest.useFakeTimers();
  try {
    const { container } = await renderUI(tile());
    expect(flatStyle(button(container)).opacity).toBeUndefined();
    await pressIn(button(container));
    expect(flatStyle(button(container)).opacity).toBe(0.7);
    await pressOut(button(container));
    await act(async () => jest.advanceTimersByTime(500));
    expect(flatStyle(button(container)).opacity).toBeUndefined();
  } finally {
    jest.useRealTimers();
  }
});
