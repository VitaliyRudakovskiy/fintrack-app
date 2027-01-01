import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { ApiError } from '@/api/client';
import { getGoal, type Goal } from '@/api/goals';
import { queryKeys } from '@/api/keys';
import { useRefreshByUser, useRefreshOnFocus } from '@/api/refresh';
import { useRetry } from '@/api/useRetry';
import { AmountText } from '@/components/ui/AmountText';
import { AppText } from '@/components/ui/AppText';
import { ListRow } from '@/components/ui/ListRow';
import { LoadError } from '@/components/ui/LoadError';
import { LayerStack, MoneyLayer } from '@/components/ui/MoneyLayer';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { useSnackbar } from '@/components/ui/Snackbar';
import { goalCaption } from '@/lib/goals';
import { spacing } from '@/theme/layout';

/** При шрифте 200% сумма меньше, но целиком. */
const HERO_MIN = 24;
const NAME = { width: 180, height: 36 };
const HERO = { width: 220, height: 62 };
const CAPTION = { width: 260, height: 23 };

/** null: такого номера цели не бывает. */
function parseId(text: string): number | null {
  const id = /^[1-9]\d*$/.test(text) ? Number(text) : NaN;
  return Number.isSafeInteger(id) ? id : null;
}

export default function GoalScreen() {
  const goalId = parseId(useLocalSearchParams<{ id: string }>().id);
  const queryKey = queryKeys.goals.detail(goalId ?? 0);
  const { data, error, isError, refetch } = useQuery({
    queryKey,
    queryFn: ({ signal }) => getGoal(goalId ?? 0, signal),
    enabled: goalId !== null,
  });
  useRefreshOnFocus([queryKey]);
  const { refreshing, onRefresh } = useRefreshByUser([queryKey]);
  const { retrying, retry } = useRetry(refetch);

  const missing = goalId === null || (error instanceof ApiError && error.status === 404);
  useLeaveMissing(missing);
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
          <View style={styles.summary}>{data ? <Summary goal={data} /> : <SummarySkeleton />}</View>
        </MoneyLayer>
        <MoneyLayer tone="surface">
          {data?.status === 'active' ? (
            <View style={styles.actions}>
              <ListRow
                icon="pencil-simple"
                title="Название и сумма"
                trailing="chevron"
                onPress={() => router.navigate(`/goals/${data.id}/edit`)}
              />
            </View>
          ) : null}
        </MoneyLayer>
      </LayerStack>
    </Screen>
  );
}

/** Цели нет: один раз сообщает об этом и возвращает к накоплениям. */
function useLeaveMissing(missing: boolean): void {
  const queryClient = useQueryClient();
  const { show } = useSnackbar();
  const left = useRef(false);

  useEffect(() => {
    if (!missing || left.current) return;
    left.current = true;
    show({ message: 'Цель удалена', tone: 'error' });
    router.dismissTo('/savings');
    // Саму цель не перечитывать: пока экран не закрыт, сервер снова ответил бы 404.
    void queryClient.invalidateQueries({ queryKey: queryKeys.goals.list });
  }, [missing, queryClient, show]);
}

function Summary({ goal }: { goal: Goal }) {
  const archived = goal.status === 'archived';
  const cents = archived ? (goal.archived_amount_cents ?? 0) : goal.current_cents;
  return (
    <>
      <AppText variant="titleLarge" color="on-goal" accessibilityRole="header">
        {goal.name}
      </AppText>
      <AmountText variant="amountHero" minFontSize={HERO_MIN} color="on-goal" cents={cents} />
      {archived ? null : (
        <AppText variant="bodyText" color="on-goal-2">
          {goalCaption(cents, goal.target_cents)}
        </AppText>
      )}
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
  actions: {
    paddingTop: spacing['space-16'],
    paddingBottom: spacing['space-16'],
    paddingHorizontal: spacing['space-20'],
  },
});
