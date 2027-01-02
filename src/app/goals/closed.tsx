import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { getGoals } from '@/api/goals';
import { queryKeys } from '@/api/keys';
import { useRefreshByUser, useRefreshOnFocus } from '@/api/refresh';
import { useRetry } from '@/api/useRetry';
import { GOAL_ROW_HEIGHT, GoalRow } from '@/components/goal/GoalRow';
import { AppText } from '@/components/ui/AppText';
import { LoadError } from '@/components/ui/LoadError';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { formatDate, toMinskDate } from '@/lib/dates';
import { closedGoals } from '@/lib/goals';
import { useToday } from '@/lib/useToday';
import { spacing } from '@/theme/layout';

const KEYS = [queryKeys.goals.list];
const SKELETONS = 4;

export default function ClosedGoalsScreen() {
  const today = useToday();
  const { data, isError, refetch } = useQuery({
    queryKey: queryKeys.goals.list,
    queryFn: ({ signal }) => getGoals(signal),
  });
  useRefreshOnFocus(KEYS);
  const { refreshing, onRefresh } = useRefreshByUser(KEYS);
  const { retrying, retry } = useRetry(refetch);
  const failed = isError || retrying;
  const goals = data && closedGoals(data);

  return (
    <Screen topColor="goal" background="goal" scroll refreshing={refreshing} onRefresh={onRefresh}>
      <ScreenHeader title="Закрытые цели" color="on-goal" />
      {!goals && failed ? (
        <LoadError variant="screen" tone="goal" retrying={retrying} onRetry={retry} />
      ) : (
        <View style={styles.content}>
          {failed ? <LoadError variant="inline" retrying={retrying} onRetry={retry} /> : null}
          {!goals ? (
            <SkeletonRows count={SKELETONS} rowHeight={GOAL_ROW_HEIGHT} tone="goal" />
          ) : goals.length === 0 ? (
            <View style={styles.empty}>
              <AppText variant="bodyText" color="on-goal-2" align="center">
                Закрытых целей пока нет
              </AppText>
            </View>
          ) : (
            <View>
              {goals.map((goal, index) => (
                <GoalRow
                  key={goal.id}
                  goal={goal}
                  closedOn={formatDate(toMinskDate(goal.archived_at ?? goal.updated_at), today)}
                  last={index === goals.length - 1}
                  onPress={() => router.navigate(`/goals/${goal.id}`)}
                />
              ))}
            </View>
          )}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    gap: spacing['space-12'],
    paddingTop: spacing['space-8'],
    paddingBottom: spacing['space-12'],
    paddingHorizontal: spacing['space-20'],
  },
  empty: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
