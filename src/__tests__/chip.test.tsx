import { act, type ComponentProps } from 'react';
import { useColorScheme } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { Chip, revealOffset } from '@/components/ui/Chip';
import { byRole, byText, flatStyle, press, pressIn, pressOut, renderUI } from '@/test-utils/render';

const deviceScheme = jest.mocked(useColorScheme);
const onPress = jest.fn();

beforeEach(() => {
  onPress.mockClear();
});

afterEach(() => {
  deviceScheme.mockReturnValue('light');
});

type Tone = NonNullable<ComponentProps<typeof Chip>['tone']>;

const chip = (container: TestInstance) => byRole(container, 'button')[0];
const glyph = (container: TestInstance, name: string) =>
  container.queryAll((node) => node.props.testID === `phosphor-react-native-${name}-regular`)[0];

// Значения выписаны из макета отдельно, чтобы ошибка в таблице цветов роняла тест.
const SELECTED: [Tone, 'light' | 'dark', string, string][] = [
  ['primary', 'light', '#1B4D3E', '#FFFFFF'],
  ['primary', 'dark', '#8CD1B2', '#0A2A1F'],
  ['savings', 'light', '#F2C14E', '#2E2205'],
  ['savings', 'dark', '#D9A83A', '#2A1E02'],
  ['goal', 'light', '#BBD3E8', '#11293E'],
  ['goal', 'dark', '#2C4C66', '#E6F0F9'],
];

test.each(SELECTED)('выбранный %s в схеме %s', async (tone, scheme, background, color) => {
  deviceScheme.mockReturnValue(scheme);
  const { container } = await renderUI(
    <Chip label="Копилка" tone={tone} selected showCaret onPress={onPress} />,
  );
  expect(flatStyle(chip(container)).backgroundColor).toBe(background);
  expect(flatStyle(byText(container, 'Копилка')[0]).color).toBe(color);
  expect(glyph(container, 'caret-down').props).toMatchObject({ width: 14, color });
});

test.each([
  ['primary', 'light', '#E7ECE9', '#14211D', '#5A6862'],
  ['savings', 'dark', '#25302B', '#ECF2EF', '#8D9C95'],
  ['goal', 'light', '#E7ECE9', '#14211D', '#5A6862'],
] as const)('невыбранный %s в схеме %s', async (tone, scheme, background, color, disabledColor) => {
  deviceScheme.mockReturnValue(scheme);
  const props = { label: 'Сегодня', tone, leftIcon: 'calendar-blank', onPress } as const;
  const { container, rerender } = await renderUI(<Chip {...props} />);
  expect(flatStyle(chip(container)).backgroundColor).toBe(background);
  expect(flatStyle(byText(container, 'Сегодня')[0]).color).toBe(color);
  expect(glyph(container, 'calendar-blank').props).toMatchObject({ width: 20, color });

  await rerender(<Chip {...props} disabled />);
  expect(flatStyle(chip(container)).backgroundColor).toBe(background);
  expect(flatStyle(chip(container)).opacity).toBeUndefined();
  expect(flatStyle(byText(container, 'Сегодня')[0]).color).toBe(disabledColor);
});

test('неактивный выбранный сохраняет цвета и бледнеет', async () => {
  const { container } = await renderUI(
    <Chip label="Копилка" selected disabled onPress={onPress} />,
  );
  expect(flatStyle(chip(container))).toMatchObject({ backgroundColor: '#1B4D3E', opacity: 0.4 });
});

test('размеры из макета, длинная подпись в одну строку с полным именем', async () => {
  const label = 'Очень длинное название цели, которое не помещается';
  const { container } = await renderUI(<Chip label={label} onPress={onPress} />);
  const style = flatStyle(chip(container));
  expect(style).toMatchObject({ minHeight: 44, borderRadius: 14, paddingHorizontal: 14, gap: 6 });
  expect(style).not.toHaveProperty('height');

  const text = byText(container, label)[0];
  expect(text.props.numberOfLines).toBe(1);
  expect(text.parent && flatStyle(text.parent).maxWidth).toBe(220);
  expect(chip(container).props.accessibilityLabel).toBe(label);
});

test('нажатие срабатывает, а у неактивного нет', async () => {
  const { container, rerender } = await renderUI(<Chip label="Сегодня" onPress={onPress} />);
  await press(chip(container));
  expect(onPress).toHaveBeenCalledTimes(1);
  await rerender(<Chip label="Сегодня" disabled onPress={onPress} />);
  await press(chip(container));
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('выбор объявляется', async () => {
  const { container, rerender } = await renderUI(<Chip label="Сегодня" onPress={onPress} />);
  expect(chip(container).props.accessibilityState).toMatchObject({ selected: false });
  await rerender(<Chip label="Сегодня" selected onPress={onPress} />);
  expect(chip(container).props.accessibilityState).toMatchObject({ selected: true });
});

describe('смещение ряда', () => {
  const viewport = { current: 0, viewport: 360, inset: 20 };

  test('видимый чип ряд не двигает', () => {
    expect(revealOffset({ ...viewport, start: 20, end: 120 })).toBe(0);
    expect(revealOffset({ ...viewport, start: 240, end: 340 })).toBe(0);
    expect(revealOffset({ ...viewport, current: 100, start: 130, end: 300 })).toBe(100);
  });

  test('чип справа прокручивается до поля экрана', () => {
    expect(revealOffset({ ...viewport, start: 241, end: 341 })).toBe(1);
    expect(revealOffset({ ...viewport, start: 700, end: 800 })).toBe(460);
  });

  test('чип слева тоже становится виден', () => {
    expect(revealOffset({ ...viewport, current: 300, start: 128, end: 220 })).toBe(108);
    expect(revealOffset({ ...viewport, current: 300, start: 20, end: 120 })).toBe(0);
  });

  test('у чипа шире экрана видно начало', () => {
    expect(revealOffset({ ...viewport, start: 200, end: 700 })).toBe(180);
  });
});

test('Chip бледнеет под пальцем', async () => {
  jest.useFakeTimers();
  try {
    const { container } = await renderUI(<Chip label="Сегодня" onPress={onPress} />);
    expect(flatStyle(chip(container)).opacity).toBeUndefined();
    await pressIn(chip(container));
    expect(flatStyle(chip(container)).opacity).toBe(0.7);
    await pressOut(chip(container));
    await act(async () => jest.advanceTimersByTime(500));
    expect(flatStyle(chip(container)).opacity).toBeUndefined();
  } finally {
    jest.useRealTimers();
  }
});
