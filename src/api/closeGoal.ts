import { ApiError } from './client';
import { archiveGoal, getGoal, type Goal } from './goals';

/**
 * already: её закрыл другой человек. changed: сумма уже другая, цель не закрыта.
 * noResponse и failed: не закрыта, насколько известно. signedOut: сеанс закончился.
 */
export type CloseOutcome =
  | { status: 'closed' | 'already' | 'changed'; goal: Goal }
  | { status: 'noResponse' | 'failed' | 'gone' | 'signedOut' };

const statusOf = (error: unknown) => (error instanceof ApiError ? error.status : null);

/** Закрывает цель, если в ней ровно столько, сколько видел человек. Одна отправка, не отклоняется. */
export async function closeGoal(id: number, shownCents: number): Promise<CloseOutcome> {
  let refusal: unknown;
  try {
    return { status: 'closed', goal: await archiveGoal(id, shownCents) };
  } catch (error) {
    refusal = error;
  }
  if (statusOf(refusal) === 401) return { status: 'signedOut' };
  if (statusOf(refusal) === 404) return { status: 'gone' };

  const code = refusal instanceof ApiError ? refusal.code : null;
  const refused = code === 'goal_changed' || code === 'conflict';
  const failed = { status: refusal instanceof ApiError ? 'failed' : 'noResponse' } as const;
  let goal: Goal;
  try {
    goal = await getGoal(id);
  } catch (error) {
    if (statusOf(error) === 401) return { status: 'signedOut' };
    return statusOf(error) === 404 ? { status: 'gone' } : failed;
  }
  if (goal.status === 'archived') return { status: refused ? 'already' : 'closed', goal };
  return code === 'goal_changed' ? { status: 'changed', goal } : failed;
}
