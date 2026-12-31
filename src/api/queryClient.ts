import { QueryClient } from '@tanstack/react-query';

import { NoResponseError } from './client';

export const STALE_AFTER_MS = 30_000;

// TanStack считает данные устаревшими уже при возрасте, равном staleTime, а нужно строго больше.
export const STALE_TIME_MS = STALE_AFTER_MS + 1;

const RETRY_DELAY_MS = 1_000;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: STALE_TIME_MS,
      networkMode: 'always',
      refetchOnReconnect: false,
      retry: (failureCount, error) => failureCount < 1 && error instanceof NoResponseError,
      retryDelay: RETRY_DELAY_MS,
    },
    mutations: {
      // Запрос без ответа мог выполниться: повтор записал бы операцию дважды.
      retry: false,
      networkMode: 'always',
    },
  },
});
