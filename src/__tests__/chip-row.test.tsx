import { act, type ReactNode } from 'react';
import { ScrollView } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { Chip, ChipRow } from '@/components/ui/Chip';
import { flatStyle, renderUI } from '@/test-utils/render';

const mockScrollTo = jest.fn();

jest.mock('react-native/Libraries/Components/ScrollView/ScrollView', () => {
  const { createElement, useImperativeHandle } =
    jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const MockScrollView = ({
    ref,
    contentContainerStyle: style,
    children,
    ...props
  }: {
    ref: React.Ref<object>;
    contentContainerStyle: object;
    children: ReactNode;
  }) => {
    useImperativeHandle(ref, () => ({ scrollTo: mockScrollTo }));
    return createElement(View, { ...props, testID: 'row' }, createElement(View, { style }, children));
  };
  return { __esModule: true, default: MockScrollView };
});

beforeEach(() => {
  mockScrollTo.mockClear();
});

const WIDTH = 100;
const layout = (node: TestInstance, x: number, width: number) =>
  act(async () => node.props.onLayout({ nativeEvent: { layout: { x, y: 0, width, height: 44 } } }));

const row = (container: TestInstance) =>
  container.queryAll((node) => node.props.testID === 'row')[0];

async function layoutAll(container: TestInstance) {
  await layout(row(container), 0, 360);
  const cells = row(container).queryAll((node) => 'onLayout' in node.props && node.props.testID !== 'row');
  for (const [index, cell] of cells.entries()) {
    await layout(cell, 20 + index * (WIDTH + 8), WIDTH);
  }
}

const chips = (selected: string | null) => (
  <ChipRow>
    {['Копилка', 'Ноутбук', 'Отпуск', 'Ремонт'].map((label) => (
      <Chip key={label} label={label} selected={label === selected} onPress={() => {}} />
    ))}
  </ChipRow>
);

test('ряд горизонтальный, поля 20', async () => {
  expect(ScrollView).toBeDefined();
  const { container } = await renderUI(chips(null));
  expect(row(container).props.horizontal).toBe(true);
  const [content] = row(container).children as TestInstance[];
  expect(flatStyle(content)).toMatchObject({ paddingHorizontal: 20, gap: 8, paddingVertical: 4 });
});

test('выбранный последний чип показывается один раз и без анимации', async () => {
  const { container, rerender } = await renderUI(chips('Ремонт'));
  await layoutAll(container);
  expect(mockScrollTo.mock.calls).toEqual([[{ x: 104, animated: false }]]);

  await rerender(chips('Копилка'));
  await layoutAll(container);
  expect(mockScrollTo).toHaveBeenCalledTimes(1);
});

test('выбранный, появившийся позже, тоже показывается', async () => {
  const { container, rerender } = await renderUI(chips(null));
  await layoutAll(container);
  expect(mockScrollTo).not.toHaveBeenCalled();
  await rerender(chips('Ремонт'));
  expect(mockScrollTo.mock.calls).toEqual([[{ x: 104, animated: false }]]);
});
