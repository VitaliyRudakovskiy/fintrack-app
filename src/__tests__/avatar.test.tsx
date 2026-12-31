import type { ComponentProps } from 'react';
import { useColorScheme } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { Avatar } from '@/components/ui/Avatar';
import { byRole, byText, flatStyle, press, renderUI } from '@/test-utils/render';

const deviceScheme = jest.mocked(useColorScheme);

afterEach(() => {
  deviceScheme.mockReturnValue('light');
});

const avatar = (props: Partial<ComponentProps<typeof Avatar>> = {}) => (
  <Avatar name="Анна" color="#8A3B5C" size={40} {...props} />
);

const root = (container: TestInstance) => container.children[0] as TestInstance;
const withBackground = (container: TestInstance, color: string) =>
  container.queryAll((node) => flatStyle(node)?.backgroundColor === color);

test.each([
  ['Анна', 'А'],
  ['  максим ', 'М'],
  ['😀 Аня', '😀'],
])('имя %j даёт букву %s', async (name, letter) => {
  const { container } = await renderUI(avatar({ name }));
  expect(byText(container, letter)).toHaveLength(1);
});

test.each([
  [20, 11],
  [32, 14],
  [40, 17],
  [44, 17],
  [64, 24],
] as const)('размер %d: круг и буква %d', async (size, fontSize) => {
  const { container } = await renderUI(avatar({ size }));
  expect(flatStyle(root(container))).toMatchObject({ width: size, height: size });
  const [letter] = byText(container, 'А');
  expect(flatStyle(letter)).toMatchObject({ fontSize, color: '#FFFFFF' });
  expect(letter.props.maxFontSizeMultiplier).toBe(1);
});

test('цвет профиля один в обеих темах, буква выбирается по нему', async () => {
  deviceScheme.mockReturnValue('dark');
  const { container } = await renderUI(avatar({ color: '#F2C14E' }));
  expect(withBackground(container, '#F2C14E')).toHaveLength(1);
  expect(flatStyle(byText(container, 'А')[0]).color).toBe('#14211D');
});

test.each(['', 'red', '#FFF', '#12345G'])('цвет %j заменяется цветами темы', async (color) => {
  const { container } = await renderUI(avatar({ color }));
  expect(withBackground(container, '#E7ECE9')).toHaveLength(1);
  expect(flatStyle(byText(container, 'А')[0]).color).toBe('#14211D');
});

test('обводка 2 снаружи и не занимает место', async () => {
  const { container } = await renderUI(avatar({ size: 20, ring: true }));
  expect(flatStyle(withBackground(container, '#FFFFFF')[0])).toMatchObject({
    position: 'absolute',
    top: -2,
    left: -2,
    right: -2,
    bottom: -2,
  });
  expect(flatStyle(root(container))).toMatchObject({ width: 20, height: 20 });
});

test('без onPress это не кнопка, читается имя', async () => {
  const { container } = await renderUI(avatar());
  expect(byRole(container, 'button')).toHaveLength(0);
  expect(root(container).props).toMatchObject({ accessible: true, 'aria-label': 'Анна' });
});

test.each([20, 32, 40, 44, 64] as const)(
  'нажимаемый %d: область не меньше 44, место по кругу',
  async (size) => {
    const onPress = jest.fn();
    const { container } = await renderUI(avatar({ size, onPress }));
    const [button] = byRole(container, 'button');
    const { width, height, margin } = flatStyle(button);
    expect(width).toBe(Math.max(44, size));
    expect(height).toBe(width);
    expect(width + 2 * margin).toBe(size);
    expect(button.props.accessibilityLabel).toBe('Анна');
    await press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  },
);

test('без имени виден значок, диктор пропускает, подпись можно задать', async () => {
  const { container, rerender } = await renderUI(avatar({ name: '  ' }));
  const glyphs = () =>
    container.queryAll((node) => node.props.testID === 'phosphor-react-native-user-regular');
  expect(glyphs()).toHaveLength(1);
  expect(root(container).props['aria-hidden']).toBe(true);

  await rerender(avatar({ name: '', accessibilityLabel: 'Профиль', onPress: jest.fn() }));
  expect(byRole(container, 'button')[0].props.accessibilityLabel).toBe('Профиль');
});
