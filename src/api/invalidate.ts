import type { QueryKey } from '@tanstack/react-query';

import type { PendingOperation } from '@/lib/pendingOperationStorage';

import { queryKeys } from './keys';
import { queryClient } from './queryClient';

export type WriteKind = PendingOperation['kind'] | 'goalArchive' | 'goal' | 'category';

const AFFECTED: Record<WriteKind, readonly QueryKey[]> = {
  transaction: [queryKeys.me, queryKeys.transactions.all, queryKeys.summary.all],
  savingsDeposit: [queryKeys.me, queryKeys.savings, queryKeys.savingsDeposits.all],
  savingsSpend: [queryKeys.savings, queryKeys.transactions.all, queryKeys.summary.all],
  goalDeposit: [queryKeys.me, queryKeys.goals.all, queryKeys.goalDeposits.all],
  goalArchive: [queryKeys.goals.all],
  goal: [queryKeys.goals.all],
  category: [queryKeys.categories, queryKeys.summary.all],
  openingBalance: [queryKeys.me],
};

/** Обновляет данные, на которые влияет запись. Ждёт ответов; их ошибки не пробрасывает. */
export async function invalidateAfter(kind: WriteKind, client = queryClient): Promise<void> {
  await Promise.all(
    AFFECTED[kind].map(async (queryKey) => {
      // Без отмены TanStack дождётся уже идущей первой загрузки, а в ней состояние до записи.
      await client.cancelQueries({ queryKey });
      await client.invalidateQueries({ queryKey });
    }),
  );
}
