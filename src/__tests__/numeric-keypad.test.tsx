import { act, useState } from 'react';
import type { TestInstance } from 'test-renderer';

import { NumericKeypad } from '@/components/ui/NumericKeypad';
import { tapFeedback } from '@/lib/haptics';
import { byRole, flatStyle, press, pressIn, pressOut, renderUI } from '@/test-utils/render';

jest.mock('@/lib/haptics', () => ({ tapFeedback: jest.fn() }));

const onChange = jest.fn();
const feedback = jest.mocked(tapFeedback);

beforeEach(() => {
  onChange.mockClear();
  feedback.mockClear();
});

const LABELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Запятая', '0', 'Стереть'];

const keys = (container: TestInstance) => byRole(container, 'button');
const key = (container: TestInstance, label: string) => keys(container)[LABELS.indexOf(label)];

async function tap(container: TestInstance, ...labels: string[]) {
  for (const label of labels) await press(key(container, label));
}

test('12 клавиш в порядке макета с подписями', async () => {
  const { container } = await renderUI(<NumericKeypad value="" onChange={onChange} />);
  expect(keys(container).map((node) => node.props.accessibilityLabel)).toEqual(LABELS);
});

test.each([
  ['regular', 58],
  ['compact', 44],
] as const)('%s: высота клавиши %d', async (size, minHeight) => {
  const { container } = await renderUI(
    <NumericKeypad value="" size={size} onChange={onChange} />,
  );
  keys(container).forEach((node) => {
    expect(flatStyle(node)).toMatchObject({ minHeight, borderRadius: 14 });
  });
});

test.each([
  ['', '5', '5'],
  ['', 'Запятая', '0,'],
  ['12,3', '4', '12,34'],
  ['12,3', 'Стереть', '12,'],
])('%j и клавиша %s дают %s', async (value, label, expected) => {
  const { container } = await renderUI(<NumericKeypad value={value} onChange={onChange} />);
  await tap(container, label);
  expect(onChange.mock.calls).toEqual([[expected]]);
  expect(feedback).toHaveBeenCalledTimes(1);
});

test.each([
  ['12,34', '5'],
  ['1,', 'Запятая'],
  ['', 'Стереть'],
  ['0', '0'],
])('%j и клавиша %s ничего не меняют', async (value, label) => {
  const { container } = await renderUI(<NumericKeypad value={value} onChange={onChange} />);
  await tap(container, label);
  expect(onChange).not.toHaveBeenCalled();
  expect(feedback).not.toHaveBeenCalled();
});

test('нажатия до перерисовки не теряются, внешний сброс учитывается', async () => {
  const { container, rerender } = await renderUI(<NumericKeypad value="" onChange={onChange} />);
  await tap(container, '1', '2', 'Запятая', '5');
  expect(onChange.mock.calls).toEqual([['1'], ['12'], ['12,'], ['12,5']]);

  await rerender(<NumericKeypad value="12,5" onChange={onChange} />);
  await rerender(<NumericKeypad value="" onChange={onChange} />);
  await tap(container, '7');
  expect(onChange).toHaveBeenLastCalledWith('7');
});

test('нажатия в одном act накапливаются и в состоянии родителя', async () => {
  let current = '';
  function Parent() {
    const [value, setValue] = useState('');
    current = value;
    return <NumericKeypad value={value} onChange={setValue} />;
  }
  const { container } = await renderUI(<Parent />);
  const targets = ['4', '2', 'Запятая', '7', '0'].map((label) => key(container, label));
  await act(async () => targets.forEach((node) => node.props.onClick({ nativeEvent: {} })));
  expect(current).toBe('42,70');
});

test('долгое нажатие на стирание очищает всё один раз', async () => {
  jest.useFakeTimers();
  try {
    const { container } = await renderUI(<NumericKeypad value="12,34" onChange={onChange} />);
    await pressIn(key(container, 'Стереть'));
    await act(async () => jest.advanceTimersByTime(600));
    await pressOut(key(container, 'Стереть'));
    expect(onChange.mock.calls).toEqual([['']]);
    expect(feedback).toHaveBeenCalledTimes(1);

    await pressIn(key(container, '5'));
    await act(async () => jest.advanceTimersByTime(600));
    await pressOut(key(container, '5'));
    expect(onChange).toHaveBeenLastCalledWith('5');
  } finally {
    jest.useRealTimers();
  }
});

test('нажатая клавиша получает фон', async () => {
  jest.useFakeTimers();
  try {
    const { container } = await renderUI(<NumericKeypad value="" onChange={onChange} />);
    expect(flatStyle(key(container, '1')).backgroundColor).toBeUndefined();
    await pressIn(key(container, '1'));
    expect(flatStyle(key(container, '1')).backgroundColor).toBe('#E7ECE9');
  } finally {
    jest.useRealTimers();
  }
});

test('неактивная: прозрачность 0,3, нажатия не работают', async () => {
  const { container } = await renderUI(
    <NumericKeypad value="1" disabled onChange={onChange} />,
  );
  expect(flatStyle(container.queryAll(() => true)[0]).opacity).toBe(0.3);
  await tap(container, '1', 'Стереть');
  expect(onChange).not.toHaveBeenCalled();
});
