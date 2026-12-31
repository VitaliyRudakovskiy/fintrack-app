import type { PendingOperation } from '@/lib/pendingOperationStorage';

import { request } from './client';
import type { Deposit, DepositReceipt, PageParams } from './deposits';
import type { Transaction } from './transactions';

export type SavingsDepositInput = Extract<PendingOperation, { kind: 'savingsDeposit' }>['body'];
export type SavingsSpendInput = Extract<PendingOperation, { kind: 'savingsSpend' }>['body'];

export type Savings = { balance_cents: number; updated_at: string };

export function getSavings(signal?: AbortSignal): Promise<Savings> {
  return request<Savings>('GET', '/savings', { signal });
}

export function getSavingsDeposits(
  page: PageParams = {},
  signal?: AbortSignal,
): Promise<Deposit[]> {
  return request<Deposit[]>('GET', '/savings/deposits', { query: page, signal });
}

export function depositSavings(
  body: SavingsDepositInput,
  idempotencyKey: string,
): Promise<DepositReceipt> {
  return request<DepositReceipt>('POST', '/savings/deposit', { body, idempotencyKey });
}

export function spendSavings(
  body: SavingsSpendInput,
  idempotencyKey: string,
): Promise<Transaction> {
  return request<Transaction>('POST', '/savings/spend', { body, idempotencyKey });
}

export function cancelSavingsDeposit(id: number): Promise<void> {
  return request('POST', `/savings/deposits/${id}/cancel`);
}

export function cancelSavingsSpend(transactionId: number): Promise<void> {
  return request('POST', `/savings/spends/${transactionId}/cancel`);
}
