import { Pressable, StyleSheet, View } from 'react-native';

import { readableOn } from '@/lib/contrast';
import { spokenProps } from '@/lib/spokenProps';
import { opacity, touchTarget } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';
import type { TextVariant } from '@/theme/typography';

import { AppText } from './AppText';
import { Icon } from './Icon';

const RING_WIDTH = 2;

const SIZES = {
  20: { letter: 'tab', icon: 12 },
  32: { letter: 'captionBold', icon: 18 },
  40: { letter: 'headline', icon: 22 },
  44: { letter: 'headline', icon: 24 },
  64: { letter: 'title', icon: 32 },
} as const satisfies Record<number, { letter: TextVariant; icon: number }>;

type AvatarProps = {
  name: string;
  /** #RRGGBB из API, одинаковый в обеих темах. */
  color: string;
  size: keyof typeof SIZES;
  /** Обводка цветом поверхности, когда аватар лежит поверх плитки. */
  ring?: boolean;
  onPress?: () => void;
  /** По умолчанию имя. Нужна нажимаемому аватару, если имени может не быть. */
  accessibilityLabel?: string;
};

export function Avatar({
  name,
  color,
  size,
  ring = false,
  onPress,
  accessibilityLabel,
}: AvatarProps) {
  const { colors } = useTheme();
  const trimmed = name.trim();
  const label = accessibilityLabel ?? trimmed;
  // По символам, а не по кодам UTF-16: половинка эмодзи не рисуется.
  const letter = Array.from(trimmed)[0]?.toUpperCase();
  const known = /^#[\da-f]{6}$/i.test(color);
  const text = known ? readableOn(color) : 'ink';

  const spoken = label ? spokenProps(label) : { 'aria-hidden': true };
  const area = Math.max(size, touchTarget);

  const circle = (
    // У нажимаемого имя читает кнопка.
    <View {...(onPress ? undefined : spoken)} style={{ width: size, height: size }}>
      {ring ? <View style={[styles.ring, { backgroundColor: colors.surface }]} /> : null}
      <View style={[styles.circle, { backgroundColor: known ? color : colors['surface-2'] }]}>
        {letter ? (
          <AppText variant={SIZES[size].letter} color={text} maxScale={1}>
            {letter}
          </AppText>
        ) : (
          <Icon name="user" size={SIZES[size].icon} color={text} />
        )}
      </View>
    </View>
  );

  if (!onPress) return circle;

  return (
    <Pressable
      accessibilityRole="button"
      aria-label={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        // Область больше круга, а место в разметке остаётся по кругу.
        { width: area, height: area, margin: (size - area) / 2 },
        pressed && styles.pressed,
      ]}
    >
      {circle}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: opacity.pressed,
  },
  ring: {
    position: 'absolute',
    top: -RING_WIDTH,
    right: -RING_WIDTH,
    bottom: -RING_WIDTH,
    left: -RING_WIDTH,
    borderRadius: 999,
  },
  circle: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
});
