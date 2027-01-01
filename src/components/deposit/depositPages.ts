import type { Deposit } from '@/api/deposits';

export const PAGE_SIZE = 100;
/** Сколько уже загруженных строк запросить ещё раз: столько отмен рядом не дадут пропуска. */
const OVERLAP = 10;

type DepositPageParam = { offset: number; anchorId: number };

/** Все пополнения без повторов в порядке API: свежие первыми. */
export function mergeDepositPages(pages: readonly Deposit[][]): Deposit[] {
  return [...new Map(pages.flat().map((item) => [item.id, item])).values()];
}

/** undefined: это конец. */
export function nextDepositPage(pages: readonly Deposit[][]): DepositPageParam | undefined {
  if ((pages.at(-1)?.length ?? 0) < PAGE_SIZE) return undefined;
  const items = mergeDepositPages(pages);
  return { offset: items.length - OVERLAP, anchorId: items[items.length - 1].id };
}
