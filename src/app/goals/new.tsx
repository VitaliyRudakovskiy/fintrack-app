import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';

import { createGoal, type Goal } from '@/api/goals';
import { invalidateAfter } from '@/api/invalidate';
import { queryKeys } from '@/api/keys';
import { GoalForm } from '@/components/goal/GoalForm';

export default function NewGoalScreen() {
  const queryClient = useQueryClient();

  const open = (goal: Goal) => {
    queryClient.setQueryData(queryKeys.goals.detail(goal.id), goal);
    // Не ждать: ответы могут идти до двух минут.
    void invalidateAfter('goal', queryClient);
    // replace: «Назад» с экрана цели не должен возвращать на заполненную форму.
    router.replace(`/goals/${goal.id}`);
  };

  return (
    <GoalForm
      title="Новая цель"
      submitLabel="Создать цель"
      failedText="Не удалось создать цель. Попробуйте ещё раз"
      unknownText="Нет ответа. Проверьте список целей, прежде чем повторять"
      onSubmit={createGoal}
      onSaved={open}
    />
  );
}
