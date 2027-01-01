import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, type ReactNode } from 'react';

import { STALE_TIME_MS } from '@/api/queryClient';

import { renderUI } from './render';

/** Экран со своим кэшем запросов. Ожидание рассчитано на поддельные таймеры. */
export async function renderScreen(element: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: STALE_TIME_MS } },
  });
  const wrap = (next: ReactNode) => (
    <QueryClientProvider client={client}>{next}</QueryClientProvider>
  );
  const { container, rerender } = await renderUI(wrap(element));
  await wait(0);

  return { container, client, rerender: (next: ReactNode) => rerender(wrap(next)) };
}

export const wait = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));

export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}
