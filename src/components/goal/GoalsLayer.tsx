import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { getGoals } from '@/api/goals';
import { queryKeys } from '@/api/keys';
import { useRetry } from '@/api/useRetry';
import { goalsSummary } from '@/components/home/goalsSummary';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { LoadError } from '@/components/ui/LoadError';
import { MoneyLayer } from '@/components/ui/MoneyLayer';
import { Skeleton, SkeletonRows } from '@/components/ui/Skeleton';
import { activeGoals } from '@/lib/goals';
import { formatMoney } from '@/lib/money';
import { spokenTextProps } from '@/lib/spokenText';
import { opacity, radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { GOAL_ROW_HEIGHT, GoalRow } from './GoalRow';

const SUM = { width: 150, height: 20 };
const SKELETONS = 3;
/** Уже заголовка нет: кнопка уходит под него. */
const TITLE_MIN = 150;

/** Активные цели и накопленное в них, вход в закрытые. */
export function GoalsLayer() {
  const { data, isError, refetch } = useQuery({
    queryKey: queryKeys.goals.list,
    queryFn: ({ signal }) => getGoals(signal),
  });
  const { retrying, retry } = useRetry(refetch);
  const failed = isError || retrying;

  const summary = data && goalsSummary(data);
  const sum =
    summary &&
    (summary.cents === null ? summary.label : `Накоплено ${formatMoney(summary.cents)}`);
  const active = data ? activeGoals(data) : [];
  const closedCount = data ? data.length - active.length : 0;

  return (
    <MoneyLayer tone="goal">
      <View style={styles.layer}>
        <View style={styles.header}>
          <View style={styles.title}>
            <AppText variant="title" color="on-goal" accessibilityRole="header">
              Цели
            </AppText>
            {sum ? (
              <AppText {...spokenTextProps(sum)} variant="label" color="on-goal-2">
                {sum}
              </AppText>
            ) : failed ? null : (
              <Skeleton {...SUM} tone="goal" />
            )}
          </View>
          <View style={styles.action}>
            <Button
              title="Новая цель"
              variant="goal"
              size="small"
              onPress={() => router.navigate('/goals/new')}
            />
          </View>
        </View>
        {failed ? <LoadError variant="inline" retrying={retrying} onRetry={retry} /> : null}
        {active.length > 0 ? (
          <View>
            {active.map((goal, index) => (
              <GoalRow
                key={goal.id}
                goal={goal}
                last={index === active.length - 1}
                onPress={() => router.navigate(`/goals/${goal.id}`)}
              />
            ))}
          </View>
        ) : data || failed ? null : (
          <SkeletonRows count={SKELETONS} rowHeight={GOAL_ROW_HEIGHT} tone="goal" />
        )}
        {closedCount > 0 ? <ClosedLink count={closedCount} /> : null}
      </View>
    </MoneyLayer>
  );
}

function ClosedLink({ count }: { count: number }) {
  const { colors } = useTheme();
  const title = 'Закрытые цели';
  return (
    <Pressable
      accessibilityRole="button"
      aria-label={`${title}, ${count}`}
      onPress={() => router.navigate('/goals/closed')}
      style={({ pressed }) => [
        styles.closed,
        { backgroundColor: colors['goal-tint'] },
        pressed && styles.pressed,
      ]}
    >
      <Icon name="archive" size={20} color="on-goal" />
      <View style={styles.closedTitle}>
        <AppText variant="body" color="on-goal">
          {title}
        </AppText>
      </View>
      <AppText variant="labelStrong" color="on-goal">
        {String(count)}
      </AppText>
      <Icon name="caret-right" size={18} color="on-goal" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  layer: {
    gap: spacing['space-12'],
    paddingVertical: spacing['space-24'],
    paddingHorizontal: spacing['space-20'],
  },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing['space-12'],
  },
  title: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: TITLE_MIN,
    minWidth: 0,
    gap: 2,
  },
  // Кнопка прижата к началу своего родителя, поэтому ему нужна ширина по содержимому.
  action: {
    maxWidth: '100%',
  },
  closed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-12'],
    minHeight: 52,
    paddingVertical: spacing['space-8'],
    paddingHorizontal: 14,
    borderRadius: radius['r-control'],
  },
  closedTitle: {
    flex: 1,
    minWidth: 0,
  },
  pressed: {
    opacity: opacity.pressed,
  },
});
