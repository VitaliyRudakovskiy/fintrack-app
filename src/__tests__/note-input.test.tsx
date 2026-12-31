import { act, type ComponentProps } from 'react';
import { TextInput } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { NoteInput } from '@/components/ui/NoteInput';
import { flatStyle, renderUI } from '@/test-utils/render';

const handlers = { onChangeText: jest.fn(), onFocus: jest.fn(), onBlur: jest.fn() };

beforeEach(() => {
  jest.clearAllMocks();
});

const note = (props: Partial<ComponentProps<typeof NoteInput>> = {}) => (
  <NoteInput value="" {...handlers} {...props} />
);
const input = (container: TestInstance) =>
  container.queryAll((node) => node.props.placeholder === 'Заметка')[0];
const frame = (container: TestInstance) => flatStyle(container.children[0] as TestInstance);

test('вид из макета', async () => {
  const { container } = await renderUI(note({ value: 'Евроопт' }));
  expect(frame(container)).toMatchObject({
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: '#E7ECE9',
  });
  expect(flatStyle(input(container))).toMatchObject({
    fontSize: 16,
    fontFamily: 'GolosText_400Regular',
    color: '#14211D',
    // Вместе с рамкой 2: поле 14, значок 20, промежуток 10.
    paddingLeft: 42,
    paddingRight: 12,
    // Без этого своя ширина input в вебе распирает рамку.
    minWidth: 0,
  });
  expect(input(container).props).toMatchObject({
    'aria-label': 'Заметка',
    placeholderTextColor: '#5A6862',
    returnKeyType: 'done',
  });
  expect(input(container).props['aria-disabled']).toBe(false);
  expect(input(container).props.multiline).not.toBe(true);
});

test('фокус меняет только цвет рамки, события доходят до родителя', async () => {
  const { container } = await renderUI(note());
  await act(async () => input(container).props.onFocus({ nativeEvent: {} }));
  expect(frame(container)).toMatchObject({ borderWidth: 2, borderColor: '#1B4D3E' });
  await act(async () => input(container).props.onChangeText?.('Хлеб'));
  await act(async () => input(container).props.onBlur({ nativeEvent: {} }));
  expect(frame(container)).toMatchObject({ borderWidth: 2, borderColor: 'transparent' });
  expect(handlers.onFocus).toHaveBeenCalledTimes(1);
  expect(handlers.onBlur).toHaveBeenCalledTimes(1);
  expect(handlers.onChangeText).toHaveBeenCalledWith('Хлеб');
});

test('неактивное поле', async () => {
  const { container } = await renderUI(note({ disabled: true }));
  expect(frame(container).opacity).toBe(0.4);
  expect(input(container).props).toMatchObject({ editable: false, 'aria-disabled': true });
});

test('фокус снимается, когда поле становится неактивным', async () => {
  const { blur } = TextInput.prototype as unknown as { blur: jest.Mock };
  const { rerender } = await renderUI(note());
  expect(blur).not.toHaveBeenCalled();
  await rerender(note({ disabled: true }));
  expect(blur).toHaveBeenCalledTimes(1);
});
