import { Text, type TextProps, type TextStyle } from 'react-native';

import type { ColorName, HexColor } from '@/theme/colors';
import { useFontsLoaded } from '@/theme/fonts';
import { useTheme } from '@/theme/ThemeProvider';
import { textStyle, type TextVariant } from '@/theme/typography';

type AppTextProps = Omit<TextProps, 'style' | 'allowFontScaling' | 'maxFontSizeMultiplier'> & {
  variant: TextVariant;
  /** Имя из темы; hex только для текста на цвете из API. */
  color?: ColorName | HexColor;
  align?: 'left' | 'center' | 'right';
  /** Цифры одной ширины, чтобы суммы в столбце стояли разряд под разрядом. */
  tabular?: boolean;
  /** Предел роста текста при увеличенном системном шрифте. */
  maxScale?: number;
  /** Вместо размера стиля; высота строки и трекинг меняются в той же доле. */
  fontSize?: number;
};

const isHex = (color: ColorName | HexColor): color is HexColor => color.startsWith('#');

function resize(style: TextStyle, fontSize: number): TextStyle {
  const { fontSize: base = fontSize, lineHeight, letterSpacing } = style;
  const ratio = fontSize / base;
  return {
    ...style,
    fontSize,
    ...(lineHeight === undefined ? undefined : { lineHeight: lineHeight * ratio }),
    ...(letterSpacing === undefined ? undefined : { letterSpacing: letterSpacing * ratio }),
  };
}

export function AppText({
  variant,
  color = 'ink',
  align,
  tabular = false,
  maxScale,
  fontSize,
  ...rest
}: AppTextProps) {
  const { colors } = useTheme();
  const fontsLoaded = useFontsLoaded();
  const style = textStyle(variant, fontsLoaded);

  return (
    <Text
      {...rest}
      maxFontSizeMultiplier={maxScale}
      style={[
        fontSize === undefined ? style : resize(style, fontSize),
        { color: isHex(color) ? color : colors[color] },
        align && { textAlign: align },
        tabular && { fontVariant: ['tabular-nums'] },
      ]}
    />
  );
}
