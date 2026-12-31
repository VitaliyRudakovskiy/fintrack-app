import type { PendingOperation } from '@/lib/pendingOperationStorage';

import { request } from './client';
import type { DepositReceipt } from './deposits';

export type OpeningBalanceInput = Extract<PendingOperation, { kind: 'openingBalance' }>['body'];

/** Отменить нельзя: в API нет такого запроса. */
export function createOpeningBalance(
  body: OpeningBalanceInput,
  idempotencyKey: string,
): Promise<DepositReceipt> {
  return request<DepositReceipt>('POST', '/balances/opening', { body, idempotencyKey });
}
