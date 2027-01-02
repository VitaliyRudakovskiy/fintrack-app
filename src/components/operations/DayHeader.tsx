import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { formatMoney } from '@/lib/money';
import { spokenTextProps } from '@/lib/spokenText';
import { useFontScale } from '@/lib/useFontScale';
import { spacing } from '@/theme/layout';

const HEIGHT = 34;
const DAY_GAP = 6;
/** «Сегодня» целиком: если рядом с крупным итогом столько нет, он уходит на вторую строку. */
const LABEL_MIN = 68;

type DayHeaderProps = {
  label: string;
  /** null: день загружен не целиком, неполный итог был бы неверным. */
  totalCents: number | null;
  first: boolean;
};

export function DayHeader({ label, totalCents, first }: DayHeaderProps) {
  const scale = useFontScale();
  const grown = scale > 1;
  const total = totalCents === null ? null : formatMoney(totalCents, { sign: true });
  return (
    <View style={[styles.day, first ? null : styles.gap, grown && styles.wrap]}>
      <View style={[styles.label, grown && { flexBasis: LABEL_MIN * scale }]}>
        <AppText variant="labelStrong" color="ink-2" accessibilityRole="header">
          {label}
        </AppText>
      </View>
      {total === null ? null : (
        <AppText
          {...spokenTextProps(total)}
          variant="label"
          color="ink-3"
          tabular
          numberOfLines={1}
        >
          {total}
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
  wrap: {
    flexWrap: 'wrap',
    rowGap: 0,
  },
  label: {
    flex: 1,
    minWidth: 0,
  },
});
