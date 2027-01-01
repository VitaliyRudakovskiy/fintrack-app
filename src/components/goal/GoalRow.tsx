import { Pressable, StyleSheet, View } from 'react-native';

import type { Goal } from '@/api/goals';
import { AppText } from '@/components/ui/AppText';
import { Icon } from '@/components/ui/Icon';
import { goalProgress } from '@/lib/goals';
import { formatMoney, spokenMoney } from '@/lib/money';
import { opacity, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

export const GOAL_ROW_HEIGHT = 74;
const CARET = 18;
const TEXT_GAP = 2;
const BAR_HEIGHT = 4;

type GoalRowProps = {
  goal: Goal;
  /** Когда закрыли, например «14 ноября»: строка показывает итог вместо накопленного. */
  closedOn?: string;
  /** Линия отделяет строку от следующей. */
  last: boolean;
  onPress: () => void;
};

/** Цель на слое goal. Боковые поля задаёт родитель. */
export function GoalRow({ goal, closedOn, last, onPress }: GoalRowProps) {
  const { colors } = useTheme();
  const { name, target_cents: target } = goal;
  const closed = closedOn !== undefined;
  const cents = closed ? (goal.archived_amount_cents ?? 0) : goal.current_cents;
  const captionWith = (money: (value: number) => string) =>
    closed ? `Закрыта ${closedOn}` : target === null ? 'Без суммы' : `из ${money(target)}`;

  return (
    <Pressable
      accessibilityRole="button"
      aria-label={`${name}, ${spokenMoney(cents)}, ${captionWith(spokenMoney)}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        !last && { borderBottomWidth: 1, borderBottomColor: colors['goal-line'] },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.main}>
        <View style={styles.texts}>
          <AppText variant="headline" color="on-goal" numberOfLines={1}>
            {name}
          </AppText>
          <AppText variant="caption" color="on-goal-2" numberOfLines={1}>
            {captionWith(formatMoney)}
          </AppText>
        </View>
        <View style={styles.amount}>
          <AppText variant="amountSmall" color="on-goal" align="right" numberOfLines={1}>
            {formatMoney(cents)}
          </AppText>
        </View>
        <Icon name="caret-right" size={CARET} color="on-goal-2" />
      </View>
      {closed || target === null ? null : (
        <View testID="goal-track" style={[styles.bar, { backgroundColor: colors['goal-tint'] }]}>
          <View
            testID="goal-progress"
            style={[
              styles.bar,
              {
                width: `${goalProgress(cents, target) * 100}%`,
                backgroundColor: colors['on-goal'],
              },
            ]}
          />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    justifyContent: 'center',
    gap: spacing['space-8'],
    minHeight: GOAL_ROW_HEIGHT,
    paddingVertical: spacing['space-8'],
  },
  main: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-12'],
  },
  texts: {
    flex: 1,
    minWidth: 0,
    gap: TEXT_GAP,
  },
  amount: {
    flexShrink: 0,
  },
  bar: {
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
  },
  pressed: {
    opacity: opacity.pressed,
  },
});
