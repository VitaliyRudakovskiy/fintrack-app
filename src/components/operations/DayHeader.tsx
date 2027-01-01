import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { formatMoney } from '@/lib/money';
import { spacing } from '@/theme/layout';

const HEIGHT = 34;
const DAY_GAP = 6;

type DayHeaderProps = {
  label: string;
  /** null: день загружен не целиком, неполный итог был бы неверным. */
  totalCents: number | null;
  first: boolean;
};

export function DayHeader({ label, totalCents, first }: DayHeaderProps) {
  return (
    <View style={[styles.day, first ? null : styles.gap]}>
      <View style={styles.label}>
        <AppText variant="labelStrong" color="ink-2" accessibilityRole="header">
          {label}
        </AppText>
      </View>
      {totalCents === null ? null : (
        <AppText variant="label" color="ink-3" tabular numberOfLines={1}>
          {formatMoney(totalCents, { sign: true })}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  day: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-12'],
    minHeight: HEIGHT,
  },
  gap: {
    marginTop: DAY_GAP,
  },
  label: {
    flex: 1,
    minWidth: 0,
  },
});
