import { useInfiniteQuery, type QueryKey } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { ISODate } from '@/lib/dates';

import { NoResponseError } from './client';

/** Последней загруженной строки в ответе нет: дальше был бы незаметный пропуск. */
class ListChangedError extends Error {
  constructor() {
    super('The list has changed');
    this.name = 'ListChangedError';
  }
}

type PageParam = {
  offset: number;
  /** Последняя загруженная строка: она должна снова прийти в начале следующей страницы. */
  anchorId: number;
  /** Только у операций: offset считается внутри этой даты. */
  to?: ISODate;
};

type PagesOptions<Item> = {
  queryKey: QueryKey;
  /** null: первая страница. */
  fetchPage: (param: PageParam | null, signal: AbortSignal) => Promise<Item[]>;
  /** undefined: загружено всё. */
  nextParam: (pages: readonly Item[][]) => PageParam | undefined;
  /** Все страницы одним списком без повторов. Постоянная функция. */
  merge: (pages: readonly Item[][]) => Item[];
  enabled?: boolean;
};

/** Список с подгрузкой, без повторов и пропусков при чужих изменениях. */
export function usePages<Item extends { id: number }>({
  queryKey,
  fetchPage,
  nextParam,
  merge,
  enabled,
}: PagesOptions<Item>) {
  const query = useInfiniteQuery({
    queryKey,
    initialPageParam: null as PageParam | null,
    enabled,
    queryFn: async ({ pageParam, signal }) => {
      const page = await fetchPage(pageParam, signal);
      if (pageParam && !page.some(({ id }) => id === pageParam.anchorId)) {
        throw new ListChangedError();
      }
      return page;
    },
    getNextPageParam: (_last, pages) => nextParam(pages),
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

  const items = useMemo(() => data && merge(data.pages), [data, merge]);

  // Пока страницы перечитываются сами, об изменении списка человеку знать незачем.
  const recovering = loadingMore && error instanceof ListChangedError;

  return {
    items,
    error,
    hasMore: hasNextPage,
    isError: query.isError && !data,
    refreshFailed: isRefetchError && !recovering,
    moreFailed: isFetchNextPageError && !recovering,
    refetch,
    loadMore,
    onEndReached,
  };
}
