import { router } from 'expo-router';
import { View } from 'react-native';

import type { Goal } from '@/api/goals';
import { AppText } from '@/components/ui/AppText';
import { ListRow } from '@/components/ui/ListRow';
import { formatDate, toMinskDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { useToday } from '@/lib/useToday';

/** Сведения о закрытой цели: изменить в ней ничего нельзя. Боковые поля задаёт родитель. */
export function ClosedGoal({ goal }: { goal: Goal }) {
  const today = useToday();
  return (
    <View>
      {goal.target_cents === null ? null : (
        <ListRow icon="target" title="Планировали" value={formatMoney(goal.target_cents)} />
      )}
      <ListRow
        icon="calendar-blank"
        title="Создана"
        value={formatDate(toMinskDate(goal.created_at), today)}
      />
      <ListRow
        icon="clock-counter-clockwise"
        title="Пополнения"
        trailing="chevron"
        onPress={() => router.navigate(`/goals/${goal.id}/deposits`)}
      />
      <AppText variant="caption" color="ink-3">
        Закрытую цель нельзя изменить, пополнить или удалить.
      </AppText>
    </View>
  );
}
