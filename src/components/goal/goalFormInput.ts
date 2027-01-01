import type { GoalInput } from '@/api/goals';
import { parseMoney } from '@/lib/money';

/** Сумма цели: null, если её не указали; undefined, если она неверна. */
export function parseTarget(text: string): number | null | undefined {
  if (text.trim() === '') return null;
  return parseMoney(text) || undefined;
}

/** null: с такими полями цель не создать. */
export function goalInput(name: string, amount: string): GoalInput | null {
  const target_cents = parseTarget(amount);
  const trimmed = name.trim();
  if (trimmed === '' || target_cents === undefined) return null;
  return { name: trimmed, target_cents };
}

/** Ноль может быть началом «0,50», поэтому он неверен, только когда ввод закончен. */
export function isWrongAmount(text: string, finished: boolean): boolean {
  if (parseTarget(text) !== undefined) return false;
  return finished || parseMoney(text) === null;
}
