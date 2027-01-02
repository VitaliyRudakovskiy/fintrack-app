import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { blockedProps } from '@/lib/a11y';
import type { ColorName } from '@/theme/colors';
import { speakAmounts } from '@/lib/money';
import { opacity, radius, spacing, touchTarget } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';

const LARGE_HEIGHT = 54;

const VARIANTS = {
  primary: { background: 'primary', text: 'on-primary' },
  soft: { background: 'primary-soft', text: 'primary' },
  danger: { background: 'danger-soft', text: 'danger' },
  savings: { background: 'on-savings', text: 'savings' },
  savingsSoft: { background: 'savings-tint', text: 'on-savings' },
  goal: { background: 'on-goal', text: 'goal' },
  goalSoft: { background: 'goal-tint', text: 'on-goal' },
} as const satisfies Record<string, { background: ColorName; text: ColorName }>;

const DISABLED = { background: 'surface-2', text: 'ink-3' } as const;

export type ButtonVariant = keyof typeof VARIANTS;

type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: 'large' | 'small';
  disabled?: boolean;
  loading?: boolean;
  /** Вид как у disabled, но фокус остаётся: пока выполняется соседнее действие. */
  blocked?: boolean;
  /** Без него ширина по содержимому. */
  fullWidth?: boolean;
  /** Узкие боковые поля: несколько кнопок в ряд. */
  compact?: boolean;
  accessibilityLabel?: string;
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'large',
  disabled = false,
  loading = false,
  blocked = false,
  fullWidth = false,
  compact = false,
  accessibilityLabel = speakAmounts(title),
}: ButtonProps) {
  const { colors } = useTheme();
  const { background, text } = disabled || blocked ? DISABLED : VARIANTS[variant];
  // Не disabled: в вебе у неактивной кнопки пропал бы фокус.
  const idle = loading || blocked;

  return (
    <Pressable
      accessibilityRole="button"
      aria-label={accessibilityLabel}
      aria-busy={loading}
      {...(disabled ? { disabled } : blockedProps(idle))}
      onPress={idle ? undefined : onPress}
      style={({ pressed }) => [
        styles.button,
        size === 'large' ? styles.large : styles.small,
        fullWidth ? styles.fullWidth : styles.byContent,
        compact && styles.compact,
        { backgroundColor: colors[background] },
        pressed && !idle && styles.pressed,
      ]}
    >
      {/* Текст остаётся в разметке, чтобы при загрузке размер кнопки не менялся. */}
      <View style={loading && styles.hidden}>
        <AppText
          variant={size === 'large' ? 'headline' : 'labelStrong'}
          color={text}
          align="center"
        >
          {title}
        </AppText>
      </View>
      {loading ? (
        <View aria-hidden style={[StyleSheet.absoluteFill, styles.indicator]}>
          <ActivityIndicator color={colors[text]} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    maxWidth: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing['space-20'],
    paddingVertical: spacing['space-8'],
    borderRadius: radius['r-button'],
  },
  large: {
    minHeight: LARGE_HEIGHT,
  },
  small: {
    minHeight: touchTarget,
  },
  fullWidth: {
    alignSelf: 'stretch',
  },
  byContent: {
    alignSelf: 'flex-start',
  },
  compact: {
    paddingHorizontal: spacing['space-4'],
  },
  pressed: {
    opacity: opacity.pressed,
  },
  hidden: {
    opacity: 0,
  },
  indicator: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
