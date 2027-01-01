import { ApiError } from './client';
import { cancelGoalDeposit, getGoal } from './goals';
import { cancelSavingsDeposit } from './savings';

export type CancelTarget =
  { kind: 'savingsDeposit'; id: number } | { kind: 'goalDeposit'; id: number; goalId: number };

/**
 * spent: в копилке столько уже нет; archived: цель закрыта. При failed исход неизвестен.
 * signedOut: сеанс закончился.
 */
export type CancelOutcome = 'cancelled' | 'spent' | 'archived' | 'failed' | 'signedOut';

const isUnauthorized = (error: unknown) => error instanceof ApiError && error.status === 401;

/** Конфликт у цели значит и «закрыта», и «уже отменено»: различает их только сама цель. */
async function goalConflict(goalId: number): Promise<CancelOutcome> {
  try {
    const { status } = await getGoal(goalId);
    return status === 'archived' ? 'archived' : 'cancelled';
  } catch (error) {
    return isUnauthorized(error) ? 'signedOut' : 'failed';
  }
}

/** Отменяет пополнение одной отправкой: деньги возвращаются тому, кто пополнял. Не отклоняется. */
export async function cancelDeposit(target: CancelTarget): Promise<CancelOutcome> {
  try {
    await (target.kind === 'savingsDeposit'
      ? cancelSavingsDeposit(target.id)
      : cancelGoalDeposit(target.id));
    return 'cancelled';
  } catch (error) {
    if (!(error instanceof ApiError)) return 'failed';
    if (isUnauthorized(error)) return 'signedOut';
    // Пополнения уже нет: его отменили раньше.
    if (error.status === 404) return 'cancelled';
    if (error.code === 'insufficient_funds') return 'spent';
    if (error.code !== 'conflict') return 'failed';
    return target.kind === 'savingsDeposit' ? 'cancelled' : goalConflict(target.goalId);
  }
}
