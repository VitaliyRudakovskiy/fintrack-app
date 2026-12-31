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

const TARGETS = ['Копилка', 'Ноутбук', 'Отпуск', 'Ремонт'];

const scroll = (container: TestInstance, x: number) =>
  act(async () => row(container).props.onScroll({ nativeEvent: { contentOffset: { x } } }));

const chips = (selected: string | null, labels = TARGETS) => (
  <ChipRow>
    {labels.map((label) => (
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
  await scroll(container, 104);

  // «Копилка» теперь за левым краем, но её выбрал сам пользователь.
  await rerender(chips('Копилка'));
  await layoutAll(container);
  expect(mockScrollTo).toHaveBeenCalledTimes(1);
});

describe('состав ряда сменился до выбора', () => {
  const cell = (container: TestInstance, index: number) =>
    row(container).queryAll((node) => 'onLayout' in node.props && node.props.testID !== 'row')[
      index
    ];

  test('новый чип впереди: ряд ждёт его размера и считает место заново', async () => {
    const { container, rerender } = await renderUI(chips(null));
    await layoutAll(container);

    await rerender(chips('Отпуск', ['Машина', ...TARGETS]));
    expect(mockScrollTo).not.toHaveBeenCalled();

    // Размеры прежних чипов не изменились: браузер сообщит только о новом.
    await layout(cell(container, 0), 20, 200);
    expect(mockScrollTo.mock.calls).toEqual([[{ x: 204, animated: false }]]);
  });

  test('выбранный занял место другого: чужой размер не используется', async () => {
    const { container, rerender } = await renderUI(chips(null));
    await layoutAll(container);

    await rerender(chips('Машина', ['Копилка', 'Ноутбук', 'Отпуск', 'Машина']));
    expect(mockScrollTo).not.toHaveBeenCalled();
    await layout(cell(container, 3), 344, 300);
    expect(mockScrollTo.mock.calls).toEqual([[{ x: 304, animated: false }]]);
  });

  test('чип ушёл и вернулся: прежний размер забыт', async () => {
    const { container, rerender } = await renderUI(chips(null));
    await layoutAll(container);
    await rerender(chips(null, TARGETS.slice(0, 3)));

    await rerender(chips('Ремонт'));
    expect(mockScrollTo).not.toHaveBeenCalled();
    await layout(cell(container, 3), 344, 300);
    expect(mockScrollTo.mock.calls).toEqual([[{ x: 304, animated: false }]]);
  });
});

test('выбранный, появившийся позже, тоже показывается', async () => {
  const { container, rerender } = await renderUI(chips(null));
  await layoutAll(container);
  expect(mockScrollTo).not.toHaveBeenCalled();
  await rerender(chips('Ремонт'));
  expect(mockScrollTo.mock.calls).toEqual([[{ x: 104, animated: false }]]);
});
