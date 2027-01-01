import type { PendingOperation } from '@/lib/pendingOperationStorage';

import { request } from './client';
import type { Deposit, DepositReceipt, PageParams } from './deposits';

/** target_cents обязателен: PUT заменяет цель целиком и очистил бы пропущенную сумму. */
export type GoalInput = { name: string; target_cents: number | null };

export type GoalDepositInput = Extract<PendingOperation, { kind: 'goalDeposit' }>['body'];

export type Goal = {
  id: number;
  name: string;
  target_cents: number | null;
  current_cents: number;
  status: 'active' | 'archived';
  archived_amount_cents: number | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

export type GoalDepositReceipt = DepositReceipt & { goal_id: number };

export function getGoals(signal?: AbortSignal): Promise<Goal[]> {
  return request<Goal[]>('GET', '/goals', { signal });
}

export function getGoal(id: number, signal?: AbortSignal): Promise<Goal> {
  return request<Goal>('GET', `/goals/${id}`, { signal });
}

export function createGoal(input: GoalInput): Promise<Goal> {
  return request<Goal>('POST', '/goals', { body: input });
}

export function updateGoal(id: number, input: GoalInput): Promise<Goal> {
  return request<Goal>('PUT', `/goals/${id}`, { body: input });
}

export function deleteGoal(id: number): Promise<void> {
  return request('DELETE', `/goals/${id}`);
}

export function getGoalDeposits(
  goalId: number,
  page: PageParams = {},
  signal?: AbortSignal,
): Promise<Deposit[]> {
  return request<Deposit[]>('GET', `/goals/${goalId}/deposits`, { query: page, signal });
}

export function depositGoal(
  goalId: number,
  body: GoalDepositInput,
  idempotencyKey: string,
): Promise<GoalDepositReceipt> {
  return request<GoalDepositReceipt>('POST', `/goals/${goalId}/deposit`, { body, idempotencyKey });
}

/**
 * Необратимо: накопленное считается потраченным. Если в цели уже не expectedCents,
 * сервер её не закроет: 409 goal_changed.
 */
export function archiveGoal(id: number, expectedCents: number): Promise<Goal> {
  return request<Goal>('POST', `/goals/${id}/archive`, {
    body: { expected_cents: expectedCents },
  });
}

export function cancelGoalDeposit(depositId: number): Promise<void> {
  return request('POST', `/goals/deposits/${depositId}/cancel`);
}
