import { act, type ReactNode } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import { createRoot } from 'test-renderer';

import { AppText } from '@/components/ui/AppText';
import { FontsLoadedContext } from '@/theme/fonts';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { textStyle, type TextVariant } from '@/theme/typography';

type Row = [
  variant: TextVariant,
  fontSize: number,
  lineHeight: number,
  weight: '400' | '500' | '600',
  letterSpacing?: number,
];

// Значения выписаны из макета отдельно, чтобы опечатка в typography.ts роняла тест.
const DESIGN: Row[] = [
  ['amountInput', 64, 70, '600', -2],
  ['amountHero', 56, 62, '600', -1.8],
  ['titleLarge', 30, 36, '600', -0.6],
  ['amountRow', 26, 31, '600', -0.4],
  ['title', 24, 29, '600'],
  ['amountSmall', 20, 25, '600'],
  ['headline', 17, 21, '600'],
  ['body', 16, 22, '500'],
  ['bodyText', 16, 23, '400'],
  ['label', 15, 20, '500'],
  ['caption', 14, 20, '400'],
  ['tab', 11, 13, '600'],
  ['tabIdle', 11, 13, '500'],
  ['rowAmount', 16, 22, '600'],
  ['key', 26, 31, '500'],
  ['labelStrong', 15, 20, '600'],
  ['labelText', 15, 20, '400'],
  ['captionStrong', 14, 20, '500'],
  ['captionBold', 14, 20, '600'],
  ['tileLabel', 13, 17, '500'],
  ['tileLabelSelected', 13, 17, '600'],
];

const FAMILY = {
  '400': 'GolosText_400Regular',
  '500': 'GolosText_500Medium',
  '600': 'GolosText_600SemiBold',
};

const deviceScheme = jest.mocked(useColorScheme);

afterEach(() => {
  deviceScheme.mockReturnValue('light');
});

async function renderText(element: ReactNode, fontsLoaded = true) {
  const root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
  const render = () =>
    act(async () => {
      root.render(
        <ThemeProvider>
          <FontsLoadedContext value={fontsLoaded}>{element}</FontsLoadedContext>
        </ThemeProvider>,
      );
    });
  await render();

  const read = () => {
    const [text] = root.container.queryAll((node) => node.children.includes('1 284,50'));
    return { props: text.props, style: StyleSheet.flatten(text.props.style) };
  };
  return { read, render };
}

describe('стили текста', () => {
  test.each(DESIGN)('%s совпадает с макетом', (...row) => {
    const [variant, fontSize, lineHeight, weight, tracking] = row;
    const metrics = {
      fontSize,
      lineHeight,
      ...(tracking === undefined ? {} : { letterSpacing: tracking }),
    };
    // toEqual на весь объект: со шрифтом нет fontWeight, без шрифта нет fontFamily.
    expect(textStyle(variant, true)).toEqual({ ...metrics, fontFamily: FAMILY[weight] });
    expect(textStyle(variant, false)).toEqual({ ...metrics, fontWeight: weight });
  });
});

describe('AppText', () => {
  test('берёт начертание из признака загрузки шрифта', async () => {
    const loaded = (await renderText(<AppText variant="title">1 284,50</AppText>, true)).read();
    expect(loaded.style.fontFamily).toBe('GolosText_600SemiBold');
    expect(loaded.style).not.toHaveProperty('fontWeight');

    const system = (await renderText(<AppText variant="title">1 284,50</AppText>, false)).read();
    expect(system.style.fontWeight).toBe('600');
    expect(system.style).not.toHaveProperty('fontFamily');
  });

  test('цвет берётся из палитры и меняется вместе с темой', async () => {
    const { read, render } = await renderText(
      <AppText variant="body" color="danger">
        1 284,50
      </AppText>,
    );
    expect(read().style.color).toBe('#AE3225');

    deviceScheme.mockReturnValue('dark');
    await render();
    expect(read().style.color).toBe('#F2938A');
  });

  test('значения по умолчанию', async () => {
    const { props, style } = (
      await renderText(<AppText variant="body">1 284,50</AppText>)
    ).read();
    expect(style.color).toBe('#14211D');
    expect(style.fontVariant).toBeUndefined();
    expect(props.maxFontSizeMultiplier).toBeUndefined();
    expect(props.allowFontScaling).not.toBe(false);
    expect(props.adjustsFontSizeToFit).not.toBe(true);
    expect(style).not.toHaveProperty('height');
    expect(style).not.toHaveProperty('maxHeight');
  });

  test('align, numberOfLines, tabular, maxScale и остальные свойства доходят до Text', async () => {
    const { props, style } = (
      await renderText(
        <AppText
          variant="amountRow"
          align="right"
          numberOfLines={1}
          tabular
          maxScale={1.5}
          testID="amount"
          accessibilityLabel="Сумма"
        >
          1 284,50
        </AppText>,
      )
    ).read();
    expect(style).toMatchObject({ textAlign: 'right', fontVariant: ['tabular-nums'] });
    expect(props).toMatchObject({
      numberOfLines: 1,
      maxFontSizeMultiplier: 1.5,
      testID: 'amount',
      accessibilityLabel: 'Сумма',
    });
  });
});

test('Text из react-native импортирует только AppText', () => {
  // Типов Node в проекте нет, поэтому нужные функции описаны здесь.
  const { readdirSync, readFileSync } = jest.requireActual<{
    readdirSync: (path: string, options: { recursive: true }) => string[];
    readFileSync: (path: string, encoding: 'utf8') => string;
  }>('node:fs');

  const importers = readdirSync('src', { recursive: true })
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => /\.tsx?$/.test(file) && !file.includes('__tests__'))
    .filter((file) =>
      /import\s*\{[^}]*\bText\b[^}]*\}\s*from\s*'react-native'/.test(
        readFileSync(`src/${file}`, 'utf8'),
      ),
    );
  expect(importers).toEqual(['components/ui/AppText.tsx']);
});
