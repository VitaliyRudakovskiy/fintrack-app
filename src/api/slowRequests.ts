import { matchQuery, useIsFetching, type QueryKey } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

export const SLOW_AFTER_MS = 3_000;

let slowCount = 0;
const listeners = new Set<() => void>();

function change(by: 1 | -1): void {
  slowCount += by;
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const isSlow = () => slowCount > 0;

/** Вызвать перед запросом, а возвращённую функцию один раз, когда он завершён. */
export function trackRequest(): () => void {
  let slow = false;
  const timer = setTimeout(() => {
    slow = true;
    change(1);
  }, SLOW_AFTER_MS);

  return () => {
    clearTimeout(timer);
    if (slow) change(-1);
  };
}

/** Какой-то запрос ждёт ответа дольше обычного. */
export function useSlowRequest(): boolean {
  return useSyncExternalStore(subscribe, isSlow, isSlow);
}

/** Экран ещё не показал данные, а сервер долго молчит. */
export function useSlowFirstLoad(keys: readonly QueryKey[]): boolean {
  const slow = useSlowRequest();
  const loading = useIsFetching({
    type: 'active',
    predicate: (query) =>
      query.state.data === undefined && keys.some((queryKey) => matchQuery({ queryKey }, query)),
  });
  return slow && loading > 0;
}
