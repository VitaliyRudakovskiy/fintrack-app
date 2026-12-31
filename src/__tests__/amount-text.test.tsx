import { act, type ComponentProps } from 'react';
import { useWindowDimensions } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { AmountText, fitFontSize } from '@/components/ui/AmountText';
import { AppText } from '@/components/ui/AppText';
import { spokenProps } from '@/lib/spokenProps.web';
import { byText, flatStyle, renderUI } from '@/test-utils/render';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(),
}));

const dimensions = jest.mocked(useWindowDimensions);
const setFontScale = (fontScale: number) =>
  dimensions.mockReturnValue({ width: 360, height: 640, scale: 2, fontScale });

beforeEach(() => {
  setFontScale(1);
});

type Props = ComponentProps<typeof AmountText>;

const root = (container: TestInstance) =>
  container.queryAll((node) => typeof node.props['aria-label'] === 'string')[0];
const texts = (container: TestInstance) =>
  container.queryAll((node) => node.props.numberOfLines === 1);
/** Первым стоит скрытый измеритель, вторым видимый текст. */
const measurer = (container: TestInstance) => texts(container)[0];
const visible = (container: TestInstance) => texts(container)[1];
const layout = (node: TestInstance, width: number) =>
  act(async () => node.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width, height: 1 } } }));

describe('что показывается', () => {
  test.each<[Props, string]>([
    [{ cents: 128450, variant: 'body' }, '1\u00A0284,50'],
    [{ cents: -999999999, variant: 'body' }, '\u22129\u00A0999\u00A0999,99'],
    [{ cents: 0, variant: 'body' }, '0,00'],
    [{ cents: 210000, sign: true, variant: 'body' }, '+2\u00A0100,00'],
    [{ text: '', variant: 'amountInput' }, '0'],
    [{ text: '0', variant: 'amountInput' }, '0'],
    [{ text: '12,', variant: 'amountInput' }, '12,'],
    [{ text: '1200,', variant: 'amountInput' }, '1\u00A0200,'],
    [{ text: '1200,5', variant: 'amountInput' }, '1\u00A0200,5'],
    [{ text: '999999999,99', variant: 'amountInput' }, '999\u00A0999\u00A0999,99'],
  ])('%j', async (props, expected) => {
    const { container } = await renderUI(<AmountText {...props} />);
    expect(visible(container).children).toEqual([expected]);
    expect(measurer(container).children).toEqual([expected]);
    expect(flatStyle(visible(container)).fontVariant).toEqual(['tabular-nums']);
  });
});

test('fitFontSize: целый размер между minimum и base', () => {
  const size = { base: 56, minimum: 40 };
  expect(fitFontSize({ ...size, available: 320, measured: 320 })).toBe(56);
  expect(fitFontSize({ ...size, available: 320, measured: 100 })).toBe(56);
  expect(fitFontSize({ ...size, available: 320, measured: 400 })).toBe(44);
  expect(fitFontSize({ ...size, available: 320, measured: 900 })).toBe(40);
  // Минимум больше базового размера не увеличивает текст.
  expect(fitFontSize({ base: 16, minimum: 40, available: 10, measured: 100 })).toBe(16);
});

test('шрифт уменьшается по ширине и растёт обратно', async () => {
  const { container, rerender } = await renderUI(
    <AmountText cents={-999999999} variant="amountHero" />,
  );
  expect(flatStyle(visible(container)).fontSize).toBe(56);

  await layout(root(container), 320);
  await layout(measurer(container), 400);
  expect(flatStyle(visible(container))).toMatchObject({ fontSize: 44 });
  expect(flatStyle(measurer(container)).fontSize).toBe(56);

  await layout(root(container), 200);
  expect(flatStyle(visible(container)).fontSize).toBe(40);

  await layout(root(container), 500);
  expect(flatStyle(visible(container)).fontSize).toBe(56);

  await layout(root(container), 320);
  await rerender(<AmountText cents={100} variant="amountHero" />);
  await layout(measurer(container), 90);
  expect(flatStyle(visible(container)).fontSize).toBe(56);
});

test.each<[Props['variant'], number, number]>([
  ['amountInput', 64, 40],
  ['amountHero', 56, 40],
  ['titleLarge', 30, 20],
  ['amountRow', 26, 16],
  ['amountSmall', 20, 14],
  ['body', 16, 13],
])('%s: от %d до %d', async (variant, base, minimum) => {
  const { container, rerender } = await renderUI(<AmountText cents={100} variant={variant} />);
  await layout(root(container), 10);
  await layout(measurer(container), 10);
  expect(flatStyle(visible(container)).fontSize).toBe(base);
  await layout(measurer(container), 1000);
  expect(flatStyle(visible(container)).fontSize).toBe(minimum);
  await rerender(<AmountText cents={100} variant={variant} minFontSize={8} />);
  expect(flatStyle(visible(container)).fontSize).toBe(8);
});

test('крупный шрифт: сумма растёт, но всё равно уменьшается до ширины строки', async () => {
  setFontScale(2);
  const { container } = await renderUI(<AmountText cents={-999999999} variant="amountHero" />);
  expect(flatStyle(visible(container)).fontSize).toBe(112);
  // Рост уже учтён в размере, второй раз система увеличивать не должна.
  expect(visible(container).props.maxFontSizeMultiplier).toBe(1);
  expect(measurer(container).props.maxFontSizeMultiplier).toBe(1);

  await layout(root(container), 320);
  await layout(measurer(container), 800);
  expect(flatStyle(visible(container)).fontSize).toBe(44);
});

describe('озвучивание', () => {
  test.each<[Props, string]>([
    [{ cents: -4270, variant: 'body' }, 'минус 42 рубля 70 копеек'],
    [{ cents: 210000, sign: true, variant: 'body' }, 'плюс 2100 рублей'],
    [{ cents: 0, sign: true, variant: 'body' }, '0 рублей'],
    [{ text: '12,', variant: 'body' }, '12 рублей'],
    [{ text: '', variant: 'body' }, '0 рублей'],
    [{ text: 'abc', variant: 'body' }, 'abc'],
  ])('%j', async (props, label) => {
    const { container } = await renderUI(<AmountText {...props} />);
    expect(root(container).props).toMatchObject({ accessible: true, 'aria-label': label });
    texts(container).forEach((node) => {
      let parent: TestInstance | null = node.parent;
      while (parent && parent.props['aria-hidden'] !== true) {
        parent = parent.parent;
      }
      expect(parent).not.toBeNull();
    });
  });

  test('в вебе подпись читается у роли img', () => {
    expect(spokenProps('1 рубль')).toEqual({ role: 'img', 'aria-label': '1 рубль' });
  });
});

test('fontSize у AppText меняет высоту строки и трекинг в той же доле', async () => {
  const { container, rerender } = await renderUI(
    <AppText variant="amountInput" fontSize={32}>
      100
    </AppText>,
  );
  expect(flatStyle(byText(container, '100')[0])).toMatchObject({
    fontSize: 32,
    lineHeight: 35,
    letterSpacing: -1,
  });
  await rerender(
    <AppText variant="body" fontSize={8}>
      100
    </AppText>,
  );
  const style = flatStyle(byText(container, '100')[0]);
  expect(style).toMatchObject({ fontSize: 8, lineHeight: 11 });
  expect(style).not.toHaveProperty('letterSpacing');
});

test('мелкий системный шрифт применяет сама система: размер не уменьшается дважды', async () => {
  setFontScale(0.85);
  const { container } = await renderUI(<AmountText cents={100} variant="amountInput" />);
  const small = flatStyle(visible(container)).fontSize;
  setFontScale(1);
  const { container: usual } = await renderUI(<AmountText cents={100} variant="amountInput" />);
  expect(small).toBe(flatStyle(visible(usual)).fontSize);
});
