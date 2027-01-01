import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useEffect, useRef } from 'react';

import { ApiError } from '@/api/client';
import { useSnackbar } from '@/components/ui/Snackbar';

type FreshRead<T> = {
  queryKey: QueryKey;
  queryFn: (context: { signal: AbortSignal }) => Promise<T>;
};

/**
 * Перечитывает данные перед окном подтверждения: суммы в нём должны быть сегодняшними.
 * Нажатия во время чтения пропускает. Не прочиталось: сообщает и onData не вызывает.
 */
export function useFreshRead<T>({ queryKey, queryFn }: FreshRead<T>) {
  const client = useQueryClient();
  const { show } = useSnackbar();
  const reading = useRef(false);
  // Окно не должно открыться поверх другого экрана.
  const focused = useIsFocused();
  const here = useRef(focused);
  useEffect(() => {
    here.current = focused;
    return () => {
      here.current = false;
    };
  }, [focused]);

  return async (onData: (data: T) => void): Promise<void> => {
    if (reading.current) return;
    reading.current = true;
    try {
      // Идущий запрос мог начаться раньше, чем данные изменились.
      await client.cancelQueries({ queryKey, exact: true });
      const data = await client.fetchQuery({ queryKey, queryFn, staleTime: 0 });
      if (here.current) onData(data);
    } catch (error) {
      // О конце сеанса и о пропавших данных сообщает сам экран.
      const known = error instanceof ApiError && [401, 404].includes(error.status);
      if (here.current && !known) show({ tone: 'error', message: 'Не удалось загрузить' });
    } finally {
      reading.current = false;
    }
  };
}
