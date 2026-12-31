import { Pressable, StyleSheet, View } from 'react-native';

import { selectionProps, spokenSelectedProps } from '@/lib/a11y';
import { opacity, spacing } from '@/theme/layout';

import { AppText } from './AppText';
import { Icon, type IconColor } from './Icon';

const HEIGHT = 56;
const HEIGHT_WITH_SUBTITLE = 60;

const TRAILING = {
  chevron: { name: 'caret-right', size: 18, color: 'ink-3' },
  check: { name: 'check', size: 22, color: 'primary' },
} as const;

type ListRowProps = {
  /** undefined: строка без значка; null или незнакомое имя: замена из Icon. */
  icon?: string | null;
  iconColor?: IconColor;
  title: string;
  subtitle?: string;
  value?: string;
  /** check: строка выбрана. chevron виден, только если строка нажимается. */
  trailing?: 'chevron' | 'check' | 'none';
  tone?: 'default' | 'danger';
  onPress?: () => void;
};

/** Строка меню или списка. Боковые поля задаёт родитель. */
export function ListRow({
  icon,
  iconColor = 'ink-2',
  title,
  subtitle,
  value,
  trailing = 'none',
  tone = 'default',
  onPress,
}: ListRowProps) {
  const danger = tone === 'danger';
  const selected = trailing === 'check';
  const mark =
    trailing === 'none' || (trailing === 'chevron' && !onPress) ? null : TRAILING[trailing];
  const label = [title, subtitle, value].filter(Boolean).join(', ');
  const height = { minHeight: subtitle ? HEIGHT_WITH_SUBTITLE : HEIGHT };

  const content = (
    <>
      {icon === undefined ? null : (
        <Icon name={icon} color={danger ? 'danger' : iconColor} filled={selected} />
      )}
      <View style={styles.texts}>
        <AppText variant="body" color={danger ? 'danger' : 'ink'} numberOfLines={2}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" color="ink-3">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {value ? (
        <View style={styles.value}>
          <AppText variant="labelText" color="ink-3" align="right" numberOfLines={1}>
            {value}
          </AppText>
        </View>
      ) : null}
      {mark ? <Icon {...mark} /> : null}
    </>
  );

  if (!onPress) {
    return (
      <View
        {...(selected ? spokenSelectedProps(label) : undefined)}
        style={[styles.row, height]}
      >
        {content}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      aria-label={label}
      {...(selected ? selectionProps(true) : undefined)}
      onPress={onPress}
      style={({ pressed }) => [styles.row, height, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-12'],
    paddingVertical: spacing['space-8'],
  },
  texts: {
    flex: 1,
    minWidth: 0,
  },
  value: {
    flexShrink: 0,
    maxWidth: '50%',
  },
  pressed: {
    opacity: opacity.pressed,
  },
});
