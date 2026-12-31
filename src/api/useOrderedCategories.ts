import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import { orderCategories } from '@/lib/categoryOrder';

import { getCategories, type Category, type TransactionType } from './categories';
import { queryKeys } from './keys';
import { getTransactions, type Transaction } from './transactions';

const RECENT = { limit: 100 };
/** Дольше экран записи операций не ждёт: сервер может просыпаться около минуты. */
const WAIT_MS = 3_000;

function countByCategory(transactions: readonly Transaction[] = []): ReadonlyMap<number, number> {
  const counts = new Map<number, number>();
  for (const { category_id: id } of transactions) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}

type OrderedCategories = {
  categories: Category[] | undefined;
  isPending: boolean;
  /** Не загрузились сами категории: без операций остаётся порядок API. */
  isError: boolean;
  refetch: () => void;
};

/** Частоты берутся один раз, пока экран открыт: иначе плитки переставлялись бы под пальцем. */
export function useOrderedCategories(type: TransactionType): OrderedCategories {
  const {
    data: all,
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey: queryKeys.categories,
    queryFn: ({ signal }) => getCategories(signal),
  });
  const { data: recent, isFetching } = useQuery({
    queryKey: queryKeys.transactions.list(RECENT),
    queryFn: ({ signal }) => getTransactions(RECENT, signal),
  });

  const [counts, setCounts] = useState<ReadonlyMap<number, number> | null>(null);
  const [waited, setWaited] = useState(false);
  if (!counts && (waited || !isFetching)) setCounts(countByCategory(recent));

  useEffect(() => {
    if (counts) return;
    const timer = setTimeout(() => setWaited(true), WAIT_MS);
    return () => clearTimeout(timer);
  }, [counts]);

  const categories = useMemo(
    () => (all && counts ? orderCategories(all, type, counts) : undefined),
    [all, type, counts],
  );

  return {
    categories,
    isPending: all ? !counts : isPending,
    isError,
    refetch: () => void refetch(),
  };
}
