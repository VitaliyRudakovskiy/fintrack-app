import { act } from 'react';
import { ActivityIndicator, useColorScheme } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { Button, type ButtonVariant } from '@/components/ui/Button';
import { byRole, byText, flatStyle, press, pressIn, pressOut, renderUI } from '@/test-utils/render';

jest.mock('react-native/Libraries/Components/ActivityIndicator/ActivityIndicator', () => ({
  __esModule: true,
  default: jest.fn(() => null),
}));

const deviceScheme = jest.mocked(useColorScheme);
const indicator = jest.mocked(ActivityIndicator as unknown as jest.Mock);
const onPress = jest.fn();

beforeEach(() => {
  onPress.mockClear();
  indicator.mockClear();
});

afterEach(() => {
  deviceScheme.mockReturnValue('light');
});

const button = (container: TestInstance) => byRole(container, 'button')[0];

// Значения выписаны из макета отдельно, чтобы ошибка в таблице вариантов роняла тест.
const COLORS: [ButtonVariant, 'light' | 'dark', string, string][] = [
  ['primary', 'light', '#1B4D3E', '#FFFFFF'],
  ['primary', 'dark', '#8CD1B2', '#0A2A1F'],
  ['soft', 'light', '#D6E6DE', '#1B4D3E'],
  ['soft', 'dark', '#21382F', '#8CD1B2'],
  ['danger', 'light', '#F8E1DD', '#AE3225'],
  ['danger', 'dark', '#42231F', '#F2938A'],
  ['savings', 'light', '#2E2205', '#F2C14E'],
  ['savings', 'dark', '#2A1E02', '#D9A83A'],
  ['savingsSoft', 'light', '#2E220521', '#2E2205'],
  ['savingsSoft', 'dark', '#2A1E022B', '#2A1E02'],
  ['goal', 'light', '#11293E', '#BBD3E8'],
  ['goal', 'dark', '#E6F0F9', '#2C4C66'],
  ['goalSoft', 'light', '#11293E1A', '#11293E'],
  ['goalSoft', 'dark', '#E6F0F91F', '#E6F0F9'],
];

test.each(COLORS)('%s в схеме %s: фон %s, текст %s', async (variant, scheme, background, color) => {
  deviceScheme.mockReturnValue(scheme);
  const { container } = await renderUI(<Button title="100" variant={variant} onPress={onPress} />);
  expect(flatStyle(button(container)).backgroundColor).toBe(background);
  expect(flatStyle(byText(container, '100')[0]).color).toBe(color);
});

test.each([
  ['light', '#E7ECE9', '#5A6862'],
  ['dark', '#25302B', '#8D9C95'],
] as const)('неактивная в схеме %s: фон %s, текст %s', async (scheme, background, color) => {
  deviceScheme.mockReturnValue(scheme);
  const { container } = await renderUI(
    <Button title="Введите сумму" variant="savings" disabled loading onPress={onPress} />,
  );
  expect(flatStyle(button(container)).backgroundColor).toBe(background);
  expect(flatStyle(byText(container, 'Введите сумму')[0]).color).toBe(color);
  expect(indicator.mock.lastCall?.[0]).toMatchObject({ color });
});

test.each([
  ['large', 54, 17],
  ['small', 44, 15],
] as const)('размер %s: высота %d, текст %d/600', async (size, minHeight, fontSize) => {
  const { container } = await renderUI(<Button title="100" size={size} onPress={onPress} />);
  const style = flatStyle(button(container));
  expect(style).toMatchObject({ minHeight, borderRadius: 16 });
  expect(style).not.toHaveProperty('height');

  const text = byText(container, '100')[0];
  expect(flatStyle(text)).toMatchObject({ fontSize, fontFamily: 'GolosText_600SemiBold' });
  expect(text.props.numberOfLines).toBeUndefined();
  expect(text.props.maxFontSizeMultiplier).toBeUndefined();
});

test('ширина по содержимому или во всю строку', async () => {
  const { container, rerender } = await renderUI(<Button title="100" onPress={onPress} />);
  expect(flatStyle(button(container)).alignSelf).toBe('flex-start');
  await rerender(<Button title="100" fullWidth onPress={onPress} />);
  expect(flatStyle(button(container)).alignSelf).toBe('stretch');
});

test('нажатие срабатывает один раз, а при disabled и loading не срабатывает', async () => {
  const { container, rerender } = await renderUI(<Button title="100" onPress={onPress} />);
  await press(button(container));
  expect(onPress).toHaveBeenCalledTimes(1);

  await rerender(<Button title="100" disabled onPress={onPress} />);
  await press(button(container));
  await rerender(<Button title="100" loading onPress={onPress} />);
  await press(button(container));
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('при загрузке текст невидим, но держит размер; индикатор цвета текста', async () => {
  const { container } = await renderUI(<Button title="Пополнить" loading onPress={onPress} />);
  const text = byText(container, 'Пополнить')[0];
  expect(text.parent && flatStyle(text.parent).opacity).toBe(0);
  expect(indicator.mock.lastCall?.[0]).toMatchObject({ color: '#FFFFFF' });
  expect(flatStyle(button(container)).backgroundColor).toBe('#1B4D3E');
  expect(button(container).props.accessibilityState).toMatchObject({ busy: true });
});

test.each([false, true])('имя для озвучивания, loading %s', async (loading) => {
  const { container, rerender } = await renderUI(
    <Button title="100" loading={loading} onPress={onPress} />,
  );
  expect(button(container).props.accessibilityLabel).toBe('100');
  await rerender(
    <Button title="100" loading={loading} accessibilityLabel="Добавить 100" onPress={onPress} />,
  );
  expect(button(container).props.accessibilityLabel).toBe('Добавить 100');
});

test('нажатая кнопка бледнее, после отпускания вид возвращается', async () => {
  jest.useFakeTimers();
  try {
    const { container } = await renderUI(<Button title="100" onPress={onPress} />);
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

describe('кнопка остаётся в фокусе, пока нажатия не проходят', () => {
  // Pressable с настоящим disabled касание не берёт, а в вебе теряет фокус.
  const reallyDisabled = (container: TestInstance) =>
    !button(container).props.onStartShouldSetResponder();

  test.each([
    ['loading', { loading: true }, false],
    ['blocked', { blocked: true }, false],
    ['disabled', { disabled: true }, true],
    ['disabled и loading', { disabled: true, loading: true }, true],
  ])('%s', async (_name, props, expected) => {
    const { container } = await renderUI(<Button title="100" {...props} onPress={onPress} />);
    expect(reallyDisabled(container)).toBe(expected);
    expect(button(container).props.accessibilityState).toMatchObject({ disabled: true });
    await press(button(container));
    expect(onPress).not.toHaveBeenCalled();
  });

  test('blocked выглядит как disabled и не бледнеет от нажатия', async () => {
    jest.useFakeTimers();
    try {
      const { container } = await renderUI(
        <Button title="Оставить" variant="soft" blocked onPress={onPress} />,
      );
      await pressIn(button(container));
      expect(flatStyle(button(container)).backgroundColor).toBe('#E7ECE9');
      expect(flatStyle(button(container)).opacity).toBeUndefined();
      expect(flatStyle(byText(container, 'Оставить')[0]).color).toBe('#5A6862');
    } finally {
      jest.useRealTimers();
    }
  });
});
