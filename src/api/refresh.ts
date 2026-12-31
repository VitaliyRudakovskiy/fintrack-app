import {
  useQueryClient,
  type Query,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { STALE_TIME_MS } from './queryClient';

type Keys = readonly QueryKey[];

async function refetchActive(
  client: QueryClient,
  keys: Keys,
  predicate?: (query: Query) => boolean,
): Promise<void> {
  await Promise.all(
    keys.map((queryKey) =>
      client.refetchQueries({ queryKey, type: 'active', predicate }, { cancelRefetch: false }),
    ),
  );
}

/** Экраны передают новый массив при каждой перерисовке: ссылка не даёт ему пересоздавать колбэк. */
function useLatestKeys(keys: Keys) {
  const latest = useRef(keys);
  useEffect(() => {
    latest.current = keys;
  });
  return latest;
}

/** Обновляет устаревшие данные экрана при возврате на него. Вызывать после useQuery. */
export function useRefreshOnFocus(keys: Keys): void {
  const client = useQueryClient();
  const keysRef = useLatestKeys(keys);

  useFocusEffect(
    useCallback(() => {
      void refetchActive(client, keysRef.current, (query) => query.isStaleByTime(STALE_TIME_MS));
    }, [client, keysRef]),
  );
}

/** Обновление жестом вниз: возраст данных не важен, фоновые запросы индикатор не включают. */
export function useRefreshByUser(keys: Keys): {
  refreshing: boolean;
  onRefresh: () => Promise<void>;
} {
  const client = useQueryClient();
  const keysRef = useLatestKeys(keys);
  const running = useRef(false);
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setRefreshing(true);
    try {
      await refetchActive(client, keysRef.current);
    } finally {
      running.current = false;
      setRefreshing(false);
    }
  }, [client, keysRef]);

  return { refreshing, onRefresh };
}
