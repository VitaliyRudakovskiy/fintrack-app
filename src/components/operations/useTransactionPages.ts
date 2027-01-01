import { queryKeys } from '@/api/keys';
import { getTransactions, type TransactionFilters } from '@/api/transactions';
import { usePages } from '@/api/usePages';
import { mergePages, nextPageParam, PAGE_SIZE } from '@/lib/operations';

type Filters = Omit<TransactionFilters, 'limit' | 'offset'>;

/** Операции периода с подгрузкой. */
export function useTransactionPages(filters: Filters) {
  return usePages({
    queryKey: queryKeys.transactions.pages(filters),
    fetchPage: (param, signal) =>
      getTransactions(
        {
          ...filters,
          to: param?.to ?? filters.to,
          offset: param?.offset ?? 0,
          limit: PAGE_SIZE,
        },
        signal,
      ),
    nextParam: nextPageParam,
    merge: mergePages,
  });
}
