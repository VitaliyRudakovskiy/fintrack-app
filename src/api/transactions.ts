import type { PendingOperation } from '@/lib/pendingOperationStorage';

import type { TransactionType } from './categories';
import { request } from './client';

export type TransactionInput = Extract<PendingOperation, { kind: 'transaction' }>['body'];

export type Transaction = {
  id: number;
  amount_cents: number;
  type: TransactionType;
  category_id: number;
  date: string;
  note: string;
  author_id: number;
  source: 'manual' | 'savings_spend';
  created_at: string;
};

export type TransactionFilters = {
  from?: string;
  to?: string;
  type?: TransactionType;
  category_id?: number;
  author_id?: number;
  limit?: number;
  offset?: number;
};

export function createTransaction(
  body: TransactionInput,
  idempotencyKey: string,
): Promise<Transaction> {
  return request<Transaction>('POST', '/transactions', { body, idempotencyKey });
}

export function getTransactions(
  filters: TransactionFilters = {},
  signal?: AbortSignal,
): Promise<Transaction[]> {
  return request<Transaction[]>('GET', '/transactions', { query: filters, signal });
}

/** Траты из копилки отменяет cancelSavingsSpend, здесь сервер ответит 409. */
export function deleteTransaction(id: number): Promise<void> {
  return request('DELETE', `/transactions/${id}`);
}
