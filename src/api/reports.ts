import type { TransactionType } from './categories';
import { request } from './client';

export type CategoryTotal = {
  category_id: number;
  name: string;
  type: TransactionType;
  amount_cents: number;
};

/** balance_cents — доходы минус расходы за период, а не баланс профиля. */
export type Summary = {
  from: string;
  to: string;
  income_cents: number;
  expense_cents: number;
  balance_cents: number;
  by_category: CategoryTotal[];
};

export function getSummary(from: string, to: string, signal?: AbortSignal): Promise<Summary> {
  return request<Summary>('GET', '/reports/summary', { query: { from, to }, signal });
}
