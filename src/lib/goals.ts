import type { Goal } from '@/api/goals';

import { formatMoney } from './money';

const NBSP = '\u00A0';

export const activeGoals = <T extends Pick<Goal, 'status'>>(goals: readonly T[]): T[] =>
  goals.filter(({ status }) => status === 'active');

/** Закрытые последними сверху. */
export function closedGoals<T extends Pick<Goal, 'id' | 'status' | 'archived_at'>>(
  goals: readonly T[],
): T[] {
  // Доли секунды бывают не всегда: с «Z» на конце строки сравнились бы неверно.
  const time = ({ archived_at }: T) => (archived_at ?? '').replace('Z', '');
  return goals
    .filter(({ status }) => status === 'archived')
    .sort((a, b) => {
      const [first, second] = [time(a), time(b)];
      return first === second ? b.id - a.id : first < second ? 1 : -1;
    });
}

/** null: такого номера цели не бывает. */
export function parseGoalId(text: string): number | null {
  const id = /^[1-9]\d*$/.test(text) ? Number(text) : NaN;
  return Number.isSafeInteger(id) ? id : null;
}

/** Какая часть суммы накоплена, от 0 до 1: больше цели полоса не растёт. */
export function goalProgress(currentCents: number, targetCents: number): number {
  return Math.min(1, Math.max(0, currentCents / targetCents));
}

/** Подпись под накопленной суммой: сколько нужно и сколько осталось. */
export function goalCaption(currentCents: number, targetCents: number | null): string {
  if (targetCents === null) return 'Без суммы';
  const target = `из ${formatMoney(targetCents)}${NBSP}BYN`;
  if (currentCents === 0) return target;
  if (currentCents === targetCents) return `${target}, сумма собрана`;
  return currentCents < targetCents
    ? `${target}, осталось ${formatMoney(targetCents - currentCents)}`
    : `${target}, больше на ${formatMoney(currentCents - targetCents)}`;
}
