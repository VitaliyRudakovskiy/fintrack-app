import { useRef, useState } from 'react';

type Retry = { retrying: boolean; retry: () => void };

/**
 * «Повторить» у запроса, данных которого нет. Без retrying полоса ошибки пропала бы:
 * такой запрос TanStack на время повтора снова считает загрузкой.
 */
export function useRetry(refetch: () => Promise<unknown>): Retry {
  const running = useRef(false);
  const [retrying, setRetrying] = useState(false);

  const run = async () => {
    // Второе нажатие может прийти раньше перерисовки.
    if (running.current) return;
    running.current = true;
    setRetrying(true);
    try {
      await refetch();
    } finally {
      running.current = false;
      setRetrying(false);
    }
  };

  return { retrying, retry: () => void run() };
}
