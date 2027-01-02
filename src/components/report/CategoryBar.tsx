import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Icon } from '@/components/ui/Icon';
import { WrapRow } from '@/components/ui/WrapRow';
import { formatMoney, spokenMoney, spokenPercent } from '@/lib/money';
import { categoryColor } from '@/theme/category-color';
import { opacity, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

export const ROW_HEIGHT = 50;
const ICON_SIZE = 20;
const CARET_SIZE = 18;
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
  onPress: () => void;
};

/** Сумма категории за период, открывает её операции. */
export function CategoryBar({
  name,
  icon,
  color,
  percentLabel,
  amountCents,
  share,
  onPress,
}: CategoryBarProps) {
  const { colors, scheme } = useTheme();
  const tint = color ? categoryColor(color, scheme) : colors['cat-other'];

  return (
    <Pressable
      accessibilityRole="button"
      aria-label={[name, spokenMoney(amountCents), spokenPercent(percentLabel)].join(', ')}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Icon name={icon} size={ICON_SIZE} color={tint} />
      <View style={styles.main}>
        {/* Ряд: сам WrapRow растягивается по высоте, если стоит в колонке. */}
        <View style={styles.texts}>
          <WrapRow
            end={
              <View style={styles.amount}>
                <AppText variant="rowAmount" align="right" tabular numberOfLines={1}>
                  {formatMoney(amountCents)}
                </AppText>
              </View>
            }
          >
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
            </View>
          </WrapRow>
        </View>
        <View
          testID="category-bar"
          style={[styles.bar, { width: `${share * 100}%`, backgroundColor: tint }]}
        />
      </View>
      <Icon name="caret-right" size={CARET_SIZE} color="ink-3" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-12'],
    minHeight: ROW_HEIGHT,
  },
  pressed: {
    opacity: opacity.pressed,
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
