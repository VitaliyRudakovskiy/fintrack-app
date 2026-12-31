import { Text, type TextProps } from 'react-native';

import type { ColorName } from '@/theme/colors';
import { useFontsLoaded } from '@/theme/fonts';
import { useTheme } from '@/theme/ThemeProvider';
import { textStyle, type TextVariant } from '@/theme/typography';

type AppTextProps = Omit<TextProps, 'style' | 'allowFontScaling' | 'maxFontSizeMultiplier'> & {
  variant: TextVariant;
  color?: ColorName;
  align?: 'left' | 'center' | 'right';
  /** Цифры одной ширины, чтобы суммы в столбце стояли разряд под разрядом. */
  tabular?: boolean;
  /** Предел роста текста при увеличенном системном шрифте. */
  maxScale?: number;
};

export function AppText({
  variant,
  color = 'ink',
  align,
  tabular = false,
  maxScale,
  ...rest
}: AppTextProps) {
  const { colors } = useTheme();
  const fontsLoaded = useFontsLoaded();

  return (
    <Text
      {...rest}
      maxFontSizeMultiplier={maxScale}
      style={[
        textStyle(variant, fontsLoaded),
        { color: colors[color] },
        align && { textAlign: align },
        tabular && { fontVariant: ['tabular-nums'] },
      ]}
    />
  );
}
