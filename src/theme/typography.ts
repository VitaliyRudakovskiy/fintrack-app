import type { TextStyle } from 'react-native';

import type { FontFamily } from './fonts';

type Weight = '400' | '500' | '600';

type TypographyStyle = {
  fontSize: number;
  lineHeight: number;
  weight: Weight;
  letterSpacing?: number;
};

const FAMILIES: Record<Weight, FontFamily> = {
  '400': 'GolosText_400Regular',
  '500': 'GolosText_500Medium',
  '600': 'GolosText_600SemiBold',
};

// Имена совпадают со стилями макета, кроме трёх: tileLabelSelected это tileLabel с весом 600,
// tabIdle это tab с весом 500, rowAmount это body с весом 600.
const typography = {
  amountInput: { fontSize: 64, lineHeight: 70, weight: '600', letterSpacing: -2 },
  amountHero: { fontSize: 56, lineHeight: 62, weight: '600', letterSpacing: -1.8 },
  titleLarge: { fontSize: 30, lineHeight: 36, weight: '600', letterSpacing: -0.6 },
  amountRow: { fontSize: 26, lineHeight: 31, weight: '600', letterSpacing: -0.4 },
  title: { fontSize: 24, lineHeight: 29, weight: '600' },
  amountSmall: { fontSize: 20, lineHeight: 25, weight: '600' },
  headline: { fontSize: 17, lineHeight: 21, weight: '600' },
  body: { fontSize: 16, lineHeight: 22, weight: '500' },
  bodyText: { fontSize: 16, lineHeight: 23, weight: '400' },
  label: { fontSize: 15, lineHeight: 20, weight: '500' },
  caption: { fontSize: 14, lineHeight: 20, weight: '400' },
  tab: { fontSize: 11, lineHeight: 13, weight: '600' },
  tabIdle: { fontSize: 11, lineHeight: 13, weight: '500' },
  rowAmount: { fontSize: 16, lineHeight: 22, weight: '600' },
  key: { fontSize: 26, lineHeight: 31, weight: '500' },
  labelStrong: { fontSize: 15, lineHeight: 20, weight: '600' },
  labelText: { fontSize: 15, lineHeight: 20, weight: '400' },
  captionStrong: { fontSize: 14, lineHeight: 20, weight: '500' },
  captionBold: { fontSize: 14, lineHeight: 20, weight: '600' },
  tileLabel: { fontSize: 13, lineHeight: 17, weight: '500' },
  tileLabelSelected: { fontSize: 13, lineHeight: 17, weight: '600' },
} as const satisfies Record<string, TypographyStyle>;

export type TextVariant = keyof typeof typography;

export const textVariants = Object.keys(typography) as TextVariant[];

export function textStyle(variant: TextVariant, fontsLoaded: boolean): TextStyle {
  const { weight, ...metrics } = typography[variant];
  // Вместе их не задавать: система добавит к готовому начертанию искусственную жирность.
  return fontsLoaded
    ? { ...metrics, fontFamily: FAMILIES[weight] }
    : { ...metrics, fontWeight: weight };
}
