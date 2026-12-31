import type { PendingOperation } from '@/lib/pendingOperationStorage';

import { request } from './client';

function moneyPath(operation: PendingOperation): string {
  switch (operation.kind) {
    case 'transaction':
      return '/transactions';
    case 'savingsDeposit':
      return '/savings/deposit';
    case 'savingsSpend':
      return '/savings/spend';
    case 'goalDeposit':
      return `/goals/${operation.goalId}/deposit`;
    case 'openingBalance':
      return '/balances/opening';
  }
}

/** Только для useMoneyMutation: операция должна быть уже сохранена в хранилище. */
export function sendMoneyOperation(operation: PendingOperation): Promise<unknown> {
  return request<unknown>('POST', moneyPath(operation), {
    body: operation.body,
    idempotencyKey: operation.key,
  });
}
