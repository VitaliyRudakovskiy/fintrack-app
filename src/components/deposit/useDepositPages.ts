import type { QueryKey } from '@tanstack/react-query';

import type { Deposit, PageParams } from '@/api/deposits';
import { usePages } from '@/api/usePages';

import { mergeDepositPages, nextDepositPage, PAGE_SIZE } from './depositPages';

/** История пополнений копилки или цели с подгрузкой. */
export function useDepositPages(
  queryKey: QueryKey,
  getDeposits: (page: PageParams, signal: AbortSignal) => Promise<Deposit[]>,
  enabled = true,
) {
  return usePages({
    queryKey,
    fetchPage: (param, signal) =>
      getDeposits({ limit: PAGE_SIZE, offset: param?.offset ?? 0 }, signal),
    nextParam: nextDepositPage,
    merge: mergeDepositPages,
    enabled,
  });
}
