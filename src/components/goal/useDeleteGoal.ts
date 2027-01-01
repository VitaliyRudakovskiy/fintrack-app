import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { ApiError } from '@/api/client';
import { currentSession } from '@/api/currentSession';
import { deleteGoal, type Goal } from '@/api/goals';
import { invalidateAfter } from '@/api/invalidate';
import { queryKeys } from '@/api/keys';
import type { ReadFresh } from '@/components/operation/useFreshRead';

const REFUSED = 'Удалить нельзя: у цели есть история пополнений. Её можно закрыть';
const FAILED = 'Не удалось удалить цель. Попробуйте ещё раз';

/** Удаление цели без денег. deleted: цели больше нет, спрашивать о ней сервер нельзя. */
export function useDeleteGoal(id: number, readFresh: ReadFresh<Goal>) {
  const client = useQueryClient();
  // Запрос из прежнего сеанса ушёл бы с токеном другого профиля.
  const [session] = useState(currentSession);
  const [shown, setShown] = useState<Goal | null>(null);
  const [deleted, setDeleted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const finish = () => {
    setDeleted(true);
    setShown(null);
    router.dismissTo('/savings');
    client.removeQueries({ queryKey: queryKeys.goals.detail(id), exact: true });
    void invalidateAfter('goal');
  };

  const ask = () =>
    readFresh(
      (goal) => {
        // Деньги появились или цель закрыли: экран обновится, и строки на нём не станет.
        if (goal.status !== 'active' || goal.current_cents !== 0) return;
        setError(null);
        setShown(goal);
      },
      // Её уже удалил другой человек.
      finish,
    );

  const confirm = async () => {
    if (currentSession() !== session) return;
    setLoading(true);
    setError(null);
    let status: number | null = null;
    let done = false;
    try {
      await deleteGoal(id);
      done = true;
    } catch (reason) {
      if (reason instanceof ApiError) status = reason.status;
    }
    setLoading(false);
    if (status === 401 || currentSession() !== session) return;

    if (done || status === 404) {
      finish();
      return;
    }
    setError(status === 409 ? REFUSED : FAILED);
    // Отказ значит, что данные на экране устарели.
    if (status === 409) void invalidateAfter('goal');
  };

  return {
    ask,
    deleted,
    dialog: {
      visible: shown !== null,
      title: `Удалить цель «${shown?.name ?? ''}»?`,
      message: 'Денег в ней нет. Восстановить цель нельзя.',
      confirmLabel: 'Удалить цель',
      confirmVariant: 'danger',
      cancelLabel: 'Оставить',
      onConfirm: confirm,
      onCancel: () => setShown(null),
      loading,
      error,
    } as const,
  };
}
