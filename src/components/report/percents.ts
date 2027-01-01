/**
 * Подписи долей, в сумме ровно 100. Остаток от округления вниз достаётся самым большим
 * дробным частям. Доля меньше процента подписана «<1%» и в сумме не участвует.
 */
export function percentLabels(amounts: readonly number[]): string[] {
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  const parts = amounts.map((amount, index) => ({
    index,
    amount,
    percent: total > 0 ? Math.floor((amount * 100) / total) : 0,
    rest: total > 0 ? (amount * 100) % total : 0,
  }));

  const visible = parts
    .filter(({ percent }) => percent >= 1)
    .sort(
      (left, right) =>
        right.rest - left.rest || right.amount - left.amount || left.index - right.index,
    );
  const missing = 100 - visible.reduce((sum, { percent }) => sum + percent, 0);
  visible.forEach((part, place) => {
    // Мелких долей может быть много, и на каждую из видимых придётся по нескольку процентов.
    part.percent +=
      Math.floor(missing / visible.length) + (place < missing % visible.length ? 1 : 0);
  });

  return parts.map(({ percent }) => (percent >= 1 ? `${percent}%` : '<1%'));
}
