import type { ComponentProps } from 'react';
import { useColorScheme } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { ColorPicker } from '@/components/ui/ColorPicker';
import { byRole, flatStyle, press, renderUI } from '@/test-utils/render';

const deviceScheme = jest.mocked(useColorScheme);
const onChange = jest.fn();

beforeEach(() => {
  onChange.mockClear();
});

afterEach(() => {
  deviceScheme.mockReturnValue('light');
});

// Название, светлый цвет, пара для тёмной темы: выписаны из макета.
const COLORS = [
  ['Зелёный', '#26704A', '#77C79C'],
  ['Коричневый', '#6B5442', '#CDB29C'],
  ['Оранжевый', '#A3541F', '#EBA06C'],
  ['Синий', '#2B6590', '#84BBE2'],
  ['Красный', '#AD3A4C', '#EE93A1'],
  ['Фиолетовый', '#7A4A7E', '#CF9FD3'],
  ['Горчичный', '#7A5D00', '#E3BF55'],
  ['Серый', '#4F5E58', '#A9B7B0'],
] as const;
const NAMES = COLORS.map(([name]) => name);

const picker = (props: Partial<ComponentProps<typeof ColorPicker>> = {}) => (
  <ColorPicker value="#A3541F" onChange={onChange} {...props} />
);

const swatches = (container: TestInstance) => byRole(container, 'button');
const names = (container: TestInstance) =>
  swatches(container).map((node) => node.props.accessibilityLabel);
const selected = (container: TestInstance) =>
  swatches(container)
    .filter((node) => node.props.accessibilityState.selected)
    .map((node) => node.props.accessibilityLabel);
const ring = (node: TestInstance) => node.children[0] as TestInstance;
const dot = (node: TestInstance) => ring(node).children[0] as TestInstance;

test.each(['light', 'dark'] as const)(
  'схема %s: показан цвет темы, отдаётся светлый',
  async (scheme) => {
    deviceScheme.mockReturnValue(scheme);
    const { container } = await renderUI(picker());
    expect(names(container)).toEqual(NAMES);
    expect(swatches(container).map((node) => flatStyle(dot(node)).backgroundColor)).toEqual(
      COLORS.map(([, light, dark]) => (scheme === 'dark' ? dark : light)),
    );
    for (const node of swatches(container)) await press(node);
    expect(onChange.mock.calls).toEqual(COLORS.map(([, light]) => [light]));
  },
);

test('регистр значения не важен, кольцо только у выбранного', async () => {
  const { container } = await renderUI(picker({ value: '#a3541f' }));
  expect(names(container)).toEqual(NAMES);
  expect(selected(container)).toEqual(['Оранжевый']);
  const looks = swatches(container).map((node) => [
    flatStyle(ring(node)).borderColor,
    flatStyle(dot(node)).width,
  ]);
  expect(looks[2]).toEqual(['#A3541F', 26]);
  looks.splice(2, 1);
  looks.forEach((look) => expect(look).toEqual(['transparent', 34]));
  expect(flatStyle(ring(swatches(container)[2]))).toMatchObject({ width: 40, borderWidth: 2.5 });
});

test('свой цвет первый и выбран, отдаётся как пришёл', async () => {
  deviceScheme.mockReturnValue('dark');
  const { container } = await renderUI(picker({ value: '#c2553a' }));
  expect(names(container)).toEqual(['Текущий цвет', ...NAMES]);
  expect(selected(container)).toEqual(['Текущий цвет']);
  const [own] = swatches(container);
  expect(flatStyle(dot(own)).backgroundColor).toBe('#c2553a');
  await press(own);
  expect(onChange.mock.calls).toEqual([['#c2553a']]);
});

test('исходный цвет остаётся в ряду после выбора другого', async () => {
  const { container } = await renderUI(picker({ value: '#A3541F', initial: '#C2553A' }));
  expect(names(container)).toEqual(['Текущий цвет', ...NAMES]);
  expect(selected(container)).toEqual(['Оранжевый']);
  await press(swatches(container)[0]);
  expect(onChange.mock.calls).toEqual([['#C2553A']]);
});

test('исходный цвет из набора второй раз не показан', async () => {
  const { container } = await renderUI(picker({ value: '#2B6590', initial: '#a3541f' }));
  expect(names(container)).toEqual(NAMES);
});

test.each([null, '', 'red', '#FFF', '#12345G'])('значение %j: ничего не выбрано', async (value) => {
  const { container } = await renderUI(picker({ value }));
  expect(names(container)).toEqual(NAMES);
  expect(selected(container)).toEqual([]);
});

/** Сколько ячеек встаёт в каждый ряд и какой они ширины, когда ряд растянут до краёв. */
function layout(container: TestInstance, width: number) {
  const rows: number[][] = [];
  let free = 0;
  for (const node of swatches(container)) {
    const style = flatStyle(node);
    expect(style).toMatchObject({ height: 44, flexGrow: 1 });
    expect(style.width).toMatch(/^[\d.]+%$/);
    const cell = (width * parseFloat(style.width)) / 100;
    if (cell > free) {
      rows.push([]);
      free = width;
    }
    rows.at(-1)!.push(cell);
    free -= cell;
  }
  return rows.map((row) => ({ count: row.length, cell: width / row.length }));
}

// Экраны 360 и 390 без полей по 20.
test.each([320, 350])('ширина %i: два ряда, нажатие не меньше 44 на 44', async (width) => {
  const { container, rerender } = await renderUI(picker());
  expect(flatStyle(swatches(container)[0].parent!)).toMatchObject({
    flexDirection: 'row',
    flexWrap: 'wrap',
  });
  const eight = layout(container, width);
  expect(eight.map(({ count }) => count)).toEqual([4, 4]);
  await rerender(picker({ initial: '#C2553A' }));
  const nine = layout(container, width);
  expect(nine.map(({ count }) => count)).toEqual([5, 4]);
  for (const { cell } of [...eight, ...nine]) expect(cell).toBeGreaterThanOrEqual(44);
});
