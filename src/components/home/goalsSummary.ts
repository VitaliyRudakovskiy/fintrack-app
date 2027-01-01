import type { Goal } from '@/api/goals';
import { activeGoals } from '@/lib/goals';
import { withWord, type WordForms } from '@/lib/money';

const GOALS: WordForms = ['цель', 'цели', 'целей'];

/** Активные цели: сколько их и сколько в них денег. cents null: активных нет. */
export function goalsSummary(goals: readonly Goal[]): { label: string; cents: number | null } {
  const active = activeGoals(goals);
  if (active.length === 0) return { label: 'Целей пока нет', cents: null };
  return {
    label: withWord(active.length, GOALS),
    cents: active.reduce((sum, { current_cents }) => sum + current_cents, 0),
  };
}
