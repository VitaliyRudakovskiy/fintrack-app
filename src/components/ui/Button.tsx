import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import type { ColorName } from '@/theme/colors';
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
  /** Без него ширина по содержимому. */
  fullWidth?: boolean;
  accessibilityLabel?: string;
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'large',
  disabled = false,
  loading = false,
  fullWidth = false,
  accessibilityLabel = title,
}: ButtonProps) {
  const { colors } = useTheme();
  const { background, text } = disabled ? DISABLED : VARIANTS[variant];

  return (
    <Pressable
      accessibilityRole="button"
      aria-label={accessibilityLabel}
      aria-busy={loading}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        size === 'large' ? styles.large : styles.small,
        fullWidth ? styles.fullWidth : styles.byContent,
        { backgroundColor: colors[background] },
        pressed && styles.pressed,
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
