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
  /** Линия отделяет строку от следующей. */
  last: boolean;
  onPress: () => void;
};

/** Активная цель на слое goal. Боковые поля задаёт родитель. */
export function GoalRow({ goal, last, onPress }: GoalRowProps) {
  const { colors } = useTheme();
  const { name, current_cents: current, target_cents: target } = goal;
  const caption = target === null ? 'Без суммы' : `из ${formatMoney(target)}`;
  const spokenCaption = target === null ? caption : `из ${spokenMoney(target)}`;

  return (
    <Pressable
      accessibilityRole="button"
      aria-label={`${name}, ${spokenMoney(current)}, ${spokenCaption}`}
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
            {caption}
          </AppText>
        </View>
        <View style={styles.amount}>
          <AppText variant="amountSmall" color="on-goal" align="right" numberOfLines={1}>
            {formatMoney(current)}
          </AppText>
        </View>
        <Icon name="caret-right" size={CARET} color="on-goal-2" />
      </View>
      {target === null ? null : (
        <View testID="goal-track" style={[styles.bar, { backgroundColor: colors['goal-tint'] }]}>
          <View
            testID="goal-progress"
            style={[
              styles.bar,
              {
                width: `${goalProgress(current, target) * 100}%`,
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
