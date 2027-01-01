import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ApiError } from '@/api/client';
import { getGoal, updateGoal, type Goal } from '@/api/goals';
import { invalidateAfter } from '@/api/invalidate';
import { queryKeys } from '@/api/keys';
import { useRetry } from '@/api/useRetry';
import { GoalForm } from '@/components/goal/GoalForm';
import { useLeaveMissingGoal } from '@/components/goal/useLeaveMissingGoal';
import { LoadError } from '@/components/ui/LoadError';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { parseGoalId } from '@/lib/goals';
import { radius, spacing } from '@/theme/layout';

const TITLE = 'Изменить цель';
const FIELD_HEIGHT = 54;

export default function EditGoalScreen() {
  const goalId = parseGoalId(useLocalSearchParams<{ id: string }>().id);
  const queryClient = useQueryClient();
  const { data, error, isError, isFetching, isFetchedAfterMount, refetch } = useQuery({
    queryKey: queryKeys.goals.detail(goalId ?? 0),
    queryFn: ({ signal }) => getGoal(goalId ?? 0, signal),
    enabled: goalId !== null,
    refetchOnMount: 'always',
  });
  const { retrying, retry } = useRetry(refetch);

  /** Заполняет форму один раз: партнёр мог изменить цель, но начатый ввод важнее. */
  const [initial, setInitial] = useState<Goal | null>(null);
  if (!initial && data && isFetchedAfterMount && !isFetching && !isError) setInitial(data);

  const [refused, setRefused] = useState<'closed' | 'missing' | null>(null);
  const missing =
    goalId === null || refused === 'missing' || (error instanceof ApiError && error.status === 404);
  useLeaveMissingGoal(missing);

  const closedBefore = initial?.status === 'archived';
  useEffect(() => {
    if (closedBefore) router.dismissTo(`/goals/${goalId}`);
  }, [closedBefore, goalId]);

  if (!initial || closedBefore) {
    return (
      <Screen>
        <ScreenHeader left="close" title={TITLE} />
        {!missing && (isError || retrying) ? (
          <LoadError variant="screen" retrying={retrying} onRetry={retry} />
        ) : (
          <View style={styles.loading}>
            <Skeleton height={FIELD_HEIGHT} radius={radius['r-control']} />
            <Skeleton height={FIELD_HEIGHT} radius={radius['r-control']} />
          </View>
        )}
      </Screen>
    );
  }

  const open = (goal: Goal) => {
    queryClient.setQueryData(queryKeys.goals.detail(goal.id), goal);
    // Не ждать: ответы могут идти до двух минут.
    void invalidateAfter('goal', queryClient);
    router.dismissTo(`/goals/${goal.id}`);
  };

  const closed = refused === 'closed' || data?.status === 'archived';
  return (
    <GoalForm
      title={TITLE}
      submitLabel="Сохранить"
      initial={initial}
      failedText="Не удалось сохранить. Попробуйте ещё раз"
      unknownText="Нет ответа. Попробуйте ещё раз"
      locked={missing ? 'Цель удалена' : closed ? 'Закрытую цель нельзя изменить' : null}
      onSubmit={(input) => updateGoal(initial.id, input)}
      onRefused={(reason) => {
        if (!(reason instanceof ApiError)) return;
        if (reason.status === 404) setRefused('missing');
        if (reason.status !== 409) return;
        setRefused('closed');
        void invalidateAfter('goal', queryClient);
      }}
      onSaved={open}
    />
  );
}

const styles = StyleSheet.create({
  loading: {
    gap: spacing['space-24'],
    paddingTop: spacing['space-24'],
    paddingHorizontal: spacing['space-20'],
  },
});
