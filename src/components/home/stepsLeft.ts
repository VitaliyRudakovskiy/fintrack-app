type Known = {
  balanceCents: number | undefined;
  /** Свои операции; нужны только при нулевом балансе. */
  own: readonly unknown[] | undefined;
  categories: readonly unknown[] | undefined;
};

export type FirstStep = 'openingBalance' | 'categories';

/** Что ещё не сделано. null: данных, чтобы это решить, пока нет. */
export function stepsLeft({ balanceCents, own, categories }: Known): FirstStep[] | null {
  if (balanceCents === undefined || !categories || (balanceCents === 0 && !own)) return null;
  const steps: FirstStep[] = [];
  if (balanceCents === 0 && own?.length === 0) steps.push('openingBalance');
  if (categories.length === 0) steps.push('categories');
  return steps;
}
