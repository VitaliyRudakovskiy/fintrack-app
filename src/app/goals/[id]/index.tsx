import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { getGoal, getGoalDeposits, type Goal } from '@/api/goals';
import { queryKeys } from '@/api/keys';
import { useRefreshByUser, useRefreshOnFocus } from '@/api/refresh';
import { useRetry } from '@/api/useRetry';
import { ClosedGoal } from '@/components/goal/ClosedGoal';
import { QuickDeposit } from '@/components/goal/QuickDeposit';
import { RECENT, RecentDeposits } from '@/components/goal/RecentDeposits';
import { useArchiveGoal } from '@/components/goal/useArchiveGoal';
import { useDeleteGoal } from '@/components/goal/useDeleteGoal';
import { isNotFound, useLeaveMissingGoal } from '@/components/goal/useLeaveMissingGoal';
import { useFreshRead } from '@/components/operation/useFreshRead';
import { AmountText } from '@/components/ui/AmountText';
import { AppText } from '@/components/ui/AppText';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ListRow } from '@/components/ui/ListRow';
import { LoadError } from '@/components/ui/LoadError';
import { LayerStack, MoneyLayer } from '@/components/ui/MoneyLayer';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatFullDate, toMinskDate } from '@/lib/dates';
import { goalCaption, parseGoalId } from '@/lib/goals';
import { spokenTextProps } from '@/lib/spokenText';
import { spacing } from '@/theme/layout';

/** При шрифте 200% сумма меньше, но целиком. */
const HERO_MIN = 24;
const NAME = { width: 180, height: 36 };
const HERO = { width: 220, height: 62 };
const CAPTION = { width: 260, height: 23 };

export default function GoalScreen() {
  const goalId = parseGoalId(useLocalSearchParams<{ id: string }>().id);
  const id = goalId ?? 0;
  const queryKey = queryKeys.goals.detail(id);
  const query = {
    queryKey,
    queryFn: ({ signal }: { signal: AbortSignal }) => getGoal(id, signal),
  };
  // Одно чтение на оба окна: второе отменило бы первое.
  const readFresh = useFreshRead(query);
  const archive = useArchiveGoal(id, readFresh);
  const removal = useDeleteGoal(id, readFresh);
  const exists = goalId !== null && !removal.deleted;
  const { data, error, isError, refetch } = useQuery({ ...query, enabled: exists });
  const archived = data?.status === 'archived';
  const recentKey = queryKeys.goalDeposits.byGoal(id, RECENT);
  const recent = useQuery({
    queryKey: recentKey,
    queryFn: ({ signal }) => getGoalDeposits(id, RECENT, signal),
    enabled: exists && !archived,
  });
  const keys = [queryKey, recentKey, queryKeys.profiles];
  useRefreshOnFocus(keys);
  const { refreshing, onRefresh } = useRefreshByUser(keys);
  const { retrying, retry } = useRetry(refetch);

  const missing = goalId === null || isNotFound(error) || isNotFound(recent.error);
  // Удалил сам человек: сообщать ему об этом незачем.
  useLeaveMissingGoal(missing && !removal.deleted);
  const failed = !missing && (isError || retrying);

  if (!data && failed) {
    return (
      <Screen>
        <ScreenHeader />
        <LoadError variant="screen" retrying={retrying} onRetry={retry} />
      </Screen>
    );
  }

  return (
    <Screen topColor="goal" scroll refreshing={refreshing} onRefresh={onRefresh}>
      <LayerStack fill>
        <MoneyLayer tone="goal">
          <ScreenHeader color="on-goal" />
          {failed ? (
            <View style={styles.error}>
              <LoadError variant="inline" retrying={retrying} onRetry={retry} />
            </View>
          ) : null}
          <View style={[styles.summary, archived && styles.closed]}>
            {data ? <Summary goal={data} /> : <SummarySkeleton />}
          </View>
          {data?.status === 'active' ? (
            <View style={styles.quick}>
              <QuickDeposit goalId={data.id} />
            </View>
          ) : null}
        </MoneyLayer>
        <MoneyLayer tone="surface">
          {missing ? null : archived ? (
            <View style={styles.actions}>
              <ClosedGoal goal={data} />
            </View>
          ) : (
            <View style={styles.actions}>
              <RecentDeposits goalId={id} deposits={recent} />
              {data ? (
                <>
                  <ListRow
                    icon="pencil-simple"
                    title="Название и сумма"
                    trailing="chevron"
                    onPress={() => router.navigate(`/goals/${id}/edit`)}
                  />
                  <ListRow
                    icon="archive"
                    title="Закрыть цель"
                    trailing="chevron"
                    onPress={archive.ask}
                  />
                  {data.current_cents === 0 ? (
                    <>
                      <ListRow
                        icon="trash"
                        title="Удалить цель"
                        tone="danger"
                        onPress={removal.ask}
                      />
                      <AppText variant="caption" color="ink-3">
                        Удалить можно только цель, которую ни разу не пополняли.
                      </AppText>
                    </>
                  ) : null}
                </>
              ) : null}
            </View>
          )}
        </MoneyLayer>
      </LayerStack>
      {/* О закрытой и удалённой спрашивать нечего. */}
      <ConfirmDialog
        {...archive.dialog}
        visible={archive.dialog.visible && !archived && !missing}
      />
      <ConfirmDialog
        {...removal.dialog}
        visible={removal.dialog.visible && !archived && !missing}
      />
    </Screen>
  );
}

function Summary({ goal }: { goal: Goal }) {
  const archived = goal.status === 'archived';
  const cents = archived ? (goal.archived_amount_cents ?? 0) : goal.current_cents;
  const caption = archived
    ? `Потрачено. Цель закрыта ${formatFullDate(toMinskDate(goal.archived_at ?? goal.updated_at))}`
    : goalCaption(cents, goal.target_cents);
  return (
    <>
      <AppText variant="titleLarge" color="on-goal" accessibilityRole="header">
        {goal.name}
      </AppText>
      <AmountText variant="amountHero" minFontSize={HERO_MIN} color="on-goal" cents={cents} />
      <AppText {...spokenTextProps(caption)} variant="bodyText" color="on-goal-2">
        {caption}
      </AppText>
    </>
  );
}

function SummarySkeleton() {
  return (
    <>
      <Skeleton {...NAME} tone="goal" />
      <Skeleton {...HERO} tone="goal" />
      <Skeleton {...CAPTION} tone="goal" />
    </>
  );
}

const styles = StyleSheet.create({
  error: {
    paddingTop: spacing['space-8'],
    paddingHorizontal: spacing['space-20'],
  },
  summary: {
    gap: spacing['space-8'],
    paddingTop: spacing['space-24'],
    paddingBottom: spacing['space-24'],
    paddingHorizontal: spacing['space-20'],
  },
  closed: {
    paddingBottom: spacing['space-32'],
  },
  quick: {
    paddingTop: spacing['space-8'],
    paddingBottom: spacing['space-24'],
    paddingHorizontal: spacing['space-20'],
  },
  actions: {
    paddingTop: spacing['space-16'],
    paddingBottom: spacing['space-16'],
    paddingHorizontal: spacing['space-20'],
  },
});
