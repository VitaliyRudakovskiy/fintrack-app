import { act, type ComponentProps } from 'react';

import { IconButton } from '@/components/ui/IconButton';
import { byRole, flatStyle, press, pressIn, pressOut, renderUI } from '@/test-utils/render';

type OptionalKeys<T> = { [K in keyof T]-?: undefined extends T[K] ? K : never }[keyof T];
type LabelIsRequired =
  'accessibilityLabel' extends OptionalKeys<ComponentProps<typeof IconButton>> ? false : true;

// Проверяет tsc: если подпись станет необязательной, здесь будет ошибка типов.
const labelIsRequired: LabelIsRequired = true;

const onPress = jest.fn();

beforeEach(() => {
  onPress.mockClear();
});

test('подпись обязательна', () => {
  expect(labelIsRequired).toBe(true);
});

test('область нажатия 44 × 44, значок 24 внутри скрыт от озвучивания', async () => {
  const { container } = await renderUI(
    <IconButton icon="caret-left" accessibilityLabel="Назад" onPress={onPress} />,
  );
  const [button] = byRole(container, 'button');
  expect(button.props.accessibilityLabel).toBe('Назад');
  expect(flatStyle(button)).toMatchObject({ minWidth: 44, minHeight: 44 });

  const [icon] = button.queryAll((node) => node.props.accessibilityElementsHidden === true);
  expect(flatStyle(icon)).toEqual({ width: 24, height: 24 });
  expect(icon.props.importantForAccessibility).toBe('no-hide-descendants');
});

test('цвет и размер доходят до значка', async () => {
  const { container } = await renderUI(
    <IconButton icon="x" accessibilityLabel="Закрыть" color="danger" size={20} onPress={onPress} />,
  );
  const [glyph] = container.queryAll(
    (node) => node.props.testID === 'phosphor-react-native-x-regular',
  );
  expect(glyph.props).toMatchObject({ width: 20, height: 20, color: '#AE3225' });
});

test('нажатие срабатывает, а у неактивной нет', async () => {
  const { container, rerender } = await renderUI(
    <IconButton icon="plus" accessibilityLabel="Добавить" onPress={onPress} />,
  );
  await press(byRole(container, 'button')[0]);
  expect(onPress).toHaveBeenCalledTimes(1);

  await rerender(
    <IconButton icon="plus" accessibilityLabel="Добавить" disabled onPress={onPress} />,
  );
  const [button] = byRole(container, 'button');
  await press(button);
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(button.props.accessibilityState).toMatchObject({ disabled: true });
  expect(flatStyle(button).opacity).toBe(0.4);
});

test('blocked: вид неактивной, но настоящего disabled нет, иначе в вебе пропал бы фокус', async () => {
  const { container } = await renderUI(
    <IconButton icon="plus" accessibilityLabel="Добавить" blocked onPress={onPress} />,
  );
  const [button] = byRole(container, 'button');
  await press(button);
  expect(onPress).not.toHaveBeenCalled();
  expect(button.props.accessibilityState).toMatchObject({ disabled: true });
  expect(flatStyle(button).opacity).toBe(0.4);
  expect(button.props.onStartShouldSetResponder()).toBe(true);
});

test('blocked от нажатия не меняет вид', async () => {
  jest.useFakeTimers();
  try {
    const { container } = await renderUI(
      <IconButton icon="plus" accessibilityLabel="Добавить" blocked onPress={onPress} />,
    );
    await pressIn(byRole(container, 'button')[0]);
    expect(flatStyle(byRole(container, 'button')[0]).opacity).toBe(0.4);
  } finally {
    jest.useRealTimers();
  }
});

test('нажатая кнопка бледнее, после отпускания вид возвращается', async () => {
  jest.useFakeTimers();
  try {
    const { container } = await renderUI(
      <IconButton icon="plus" accessibilityLabel="Добавить" onPress={onPress} />,
    );
    const [node] = byRole(container, 'button');
    expect(flatStyle(node).opacity).toBeUndefined();

    await pressIn(node);
    expect(flatStyle(byRole(container, 'button')[0]).opacity).toBe(0.7);

    await pressOut(node);
    await act(async () => jest.runAllTimers());
    expect(flatStyle(byRole(container, 'button')[0]).opacity).toBeUndefined();
  } finally {
    jest.useRealTimers();
  }
});
