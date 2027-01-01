import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';

import { ApiError } from '@/api/client';
import { queryKeys } from '@/api/keys';
import { useSnackbar } from '@/components/ui/Snackbar';

export const isNotFound = (error: Error | null) =>
  error instanceof ApiError && error.status === 404;

/** Цели нет: один раз сообщает об этом и возвращает к накоплениям. */
export function useLeaveMissingGoal(missing: boolean): void {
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
