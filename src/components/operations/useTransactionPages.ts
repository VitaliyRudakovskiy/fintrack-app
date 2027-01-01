import { useInfiniteQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { NoResponseError } from '@/api/client';
import { queryKeys } from '@/api/keys';
import { getTransactions, type TransactionFilters } from '@/api/transactions';
import { mergePages, nextPageParam, PAGE_SIZE, type PageParam } from '@/lib/operations';

/** Последней загруженной строки в ответе нет: дальше был бы незаметный пропуск. */
class ListChangedError extends Error {
  constructor() {
    super('The list has changed');
    this.name = 'ListChangedError';
  }
}

type Filters = Omit<TransactionFilters, 'limit' | 'offset'>;

/** Операции периода с подгрузкой, без повторов и пропусков при чужих изменениях. */
export function useTransactionPages(filters: Filters) {
  const query = useInfiniteQuery({
    queryKey: queryKeys.transactions.pages(filters),
    initialPageParam: null as PageParam,
    queryFn: async ({ pageParam, signal }) => {
      const page = await getTransactions(
        {
          ...filters,
          to: pageParam?.to ?? filters.to,
          offset: pageParam?.offset ?? 0,
          limit: PAGE_SIZE,
        },
        signal,
      );
      if (pageParam && !page.some(({ id }) => id === pageParam.anchorId)) {
        throw new ListChangedError();
      }
      return page;
    },
    getNextPageParam: (_last, pages) => nextPageParam(pages),
    retry: (failureCount, error) => failureCount < 1 && error instanceof NoResponseError,
  });
  const {
    data,
    error,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchNextPageError,
    isRefetchError,
    refetch,
  } = query;

  const [loadingMore, setLoadingMore] = useState(false);
  // Страницы не удалось перечитать: продолжить, как только это получится.
  const interrupted = useRef(false);

  const loadMore = useCallback(async () => {
    interrupted.current = false;
    setLoadingMore(true);
    const next = await fetchNextPage();
    if (next.error instanceof ListChangedError) {
      const { isError } = await refetch();
      interrupted.current = isError;
      if (!isError) await fetchNextPage();
    }
    setLoadingMore(false);
  }, [fetchNextPage, refetch]);

  // Подгрузка отменила бы идущее обновление, поэтому ждёт его. Сам список конец
  // второй раз не сообщит, пока его длина прежняя.
  const waiting = useRef(false);
  const canLoad = hasNextPage && !isFetching && !isFetchNextPageError;
  useEffect(() => {
    if (!canLoad) return;
    if (!waiting.current && (isRefetchError || !interrupted.current)) return;
    waiting.current = false;
    void loadMore();
  }, [canLoad, isRefetchError, loadMore]);

  const onEndReached = () => {
    if (canLoad) void loadMore();
    else if (isFetching) waiting.current = true;
  };

  const items = useMemo(() => data && mergePages(data.pages), [data]);

  // Пока страницы перечитываются сами, об изменении списка человеку знать незачем.
  const recovering = loadingMore && error instanceof ListChangedError;

  return {
    items,
    hasMore: hasNextPage,
    isError: query.isError && !data,
    refreshFailed: isRefetchError && !recovering,
    moreFailed: isFetchNextPageError && !recovering,
    refetch,
    loadMore,
    onEndReached,
  };
}
