import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Icon } from '@/components/ui/Icon';
import { spaceKeyProps } from '@/lib/spaceKey';
import { useFontScale } from '@/lib/useFontScale';
import { categoryColor } from '@/theme/category-color';
import { opacity, radius } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import type { Preset } from './presets';

const HEIGHT = 52;
/** Уже «Подработка» в две колонки не помещается и рвётся посреди слова. */
const WIDE_FROM = 380;
/** С такого увеличения шрифта карточки стоят в одну колонку. */
export const ONE_COLUMN_FROM = 1.3;
const WIDE = { gap: 6, paddingHorizontal: 10 };
const NARROW = { gap: 4, paddingHorizontal: 8 };
const ICON_SIZE = 20;
const MARK_SIZE = 22;

const MARKS = {
  on: { name: 'check-circle', color: 'primary', filled: true },
  off: { name: 'circle', color: 'ink-3', filled: false },
  /** Не создалась. */
  failed: { name: 'warning-circle', color: 'danger', filled: true },
} as const;

type PresetCardProps = {
  preset: Preset;
  status: keyof typeof MARKS;
  disabled: boolean;
  onPress: () => void;
};

export function PresetCard({
  preset: { name, icon, color },
  status,
  disabled,
  onPress,
}: PresetCardProps) {
  const { colors, scheme } = useTheme();
  const scale = useFontScale();
  const wide = useWindowDimensions().width >= WIDE_FROM || scale >= ONE_COLUMN_FROM;
  return (
    <Pressable
      role="checkbox"
      aria-checked={status !== 'off'}
      aria-label={status === 'failed' ? `${name}, не создана` : name}
      disabled={disabled}
      onPress={onPress}
      {...(disabled ? undefined : spaceKeyProps(onPress))}
      style={({ pressed }) => [
        styles.card,
        wide ? WIDE : NARROW,
        { backgroundColor: colors[status === 'failed' ? 'danger-soft' : 'surface-2'] },
        pressed && styles.pressed,
      ]}
    >
      <Icon name={icon} size={ICON_SIZE} color={categoryColor(color, scheme)} />
      <View style={styles.name}>
        <AppText variant={wide ? 'body' : 'captionStrong'}>{name}</AppText>
      </View>
      <Icon {...MARKS[status]} size={MARK_SIZE} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: HEIGHT,
    borderRadius: radius['r-control'],
  },
  name: {
    flex: 1,
    minWidth: 0,
  },
  pressed: {
    opacity: opacity.pressed,
  },
});
