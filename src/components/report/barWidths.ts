/** Длины полос: большая занимает available, меньшая пропорциональна, но не уже своей подписи. */
export function barWidths(
  income: number,
  expense: number,
  available: number,
  minIncome: number,
  minExpense: number,
): [income: number, expense: number] {
  const largest = Math.max(income, expense);
  const width = (value: number, minimum: number) =>
    largest > 0 ? Math.max(minimum, (available * value) / largest) : minimum;
  return [width(income, minIncome), width(expense, minExpense)];
}
