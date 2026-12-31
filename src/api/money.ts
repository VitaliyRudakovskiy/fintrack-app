import type { PendingOperation } from '@/lib/pendingOperationStorage';

import { createOpeningBalance } from './balances';
import { depositGoal } from './goals';
import { depositSavings, spendSavings } from './savings';
import { createTransaction } from './transactions';

/** Только для useMoneyMutation: операция должна быть уже сохранена в хранилище. */
export function sendMoneyOperation(operation: PendingOperation): Promise<unknown> {
  switch (operation.kind) {
    case 'transaction':
      return createTransaction(operation.body, operation.key);
    case 'savingsDeposit':
      return depositSavings(operation.body, operation.key);
    case 'savingsSpend':
      return spendSavings(operation.body, operation.key);
    case 'goalDeposit':
      return depositGoal(operation.goalId, operation.body, operation.key);
    case 'openingBalance':
      return createOpeningBalance(operation.body, operation.key);
  }
}
