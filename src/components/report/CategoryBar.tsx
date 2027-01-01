import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Icon } from '@/components/ui/Icon';
import { formatMoney, spokenMoney, spokenPercent } from '@/lib/money';
import { spokenProps } from '@/lib/spokenProps';
import { categoryColor } from '@/theme/category-color';
import { spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

export const ROW_HEIGHT = 50;
const ICON_SIZE = 20;
const AMOUNT_MIN = 76;
const BAR_HEIGHT = 8;

type CategoryBarProps = {
  name: string;
  icon: string | null;
  /** Светлый цвет категории из API. */
  color: string | null;
  percentLabel: string;
  amountCents: number;
  /** Доля от самой большой суммы, от 0 до 1. */
  share: number;
};

/** Сумма категории за период. */
export function CategoryBar({
  name,
  icon,
  color,
  percentLabel,
  amountCents,
  share,
}: CategoryBarProps) {
  const { colors, scheme } = useTheme();
  const tint = color ? categoryColor(color, scheme) : colors['cat-other'];

  return (
    <View
      {...spokenProps([name, spokenMoney(amountCents), spokenPercent(percentLabel)].join(', '))}
      style={styles.row}
    >
      <Icon name={icon} size={ICON_SIZE} color={tint} />
      <View style={styles.main}>
        <View style={styles.texts}>
          <View style={styles.name}>
            <AppText variant="body" numberOfLines={1}>
              {name}
            </AppText>
          </View>
          <View style={styles.fixed}>
            <AppText variant="caption" color="ink-3" numberOfLines={1}>
              {percentLabel}
            </AppText>
          </View>
          <View style={[styles.fixed, styles.amount]}>
            <AppText variant="rowAmount" align="right" tabular numberOfLines={1}>
              {formatMoney(amountCents)}
            </AppText>
          </View>
        </View>
        <View
          testID="category-bar"
          style={[styles.bar, { width: `${share * 100}%`, backgroundColor: tint }]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-12'],
    minHeight: ROW_HEIGHT,
  },
  main: {
    flex: 1,
    minWidth: 0,
  },
  texts: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-12'],
  },
  name: {
    flex: 1,
    minWidth: 0,
  },
  fixed: {
    flexShrink: 0,
  },
  amount: {
    minWidth: AMOUNT_MIN,
  },
  bar: {
    height: BAR_HEIGHT,
    minWidth: BAR_HEIGHT,
    marginTop: 6,
    borderRadius: BAR_HEIGHT / 2,
  },
});
