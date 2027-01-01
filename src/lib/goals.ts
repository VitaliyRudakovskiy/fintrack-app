import { formatMoney } from './money';

const NBSP = '\u00A0';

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
