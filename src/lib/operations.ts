import type { Transaction } from '@/api/transactions';

import type { ISODate } from './dates';

export const PAGE_SIZE = 100;
/** Сколько уже загруженных строк запросить ещё раз: столько удалений рядом не дадут пропуска. */
const OVERLAP = 10;

/** offset считается внутри даты to: операции с более новыми датами его не сдвигают. */
export type PageParam = { to: ISODate; offset: number; anchorId: number } | null;

export type DaySection = {
  date: ISODate;
  /** null: день загружен не целиком. */
  totalCents: number | null;
  items: Transaction[];
};

/** Все операции без повторов в порядке API: дата, затем id, по убыванию. */
export function mergePages(pages: readonly Transaction[][]): Transaction[] {
  const byId = new Map(pages.flat().map((item) => [item.id, item]));
  return [...byId.values()].sort(
    (left, right) =>
      (left.date < right.date ? 1 : left.date > right.date ? -1 : 0) || right.id - left.id,
  );
}

/**
 * Следующая страница начинается чуть раньше последней загруженной строки. Нет её в ответе —
 * список изменился сильнее, чем на OVERLAP, и страницы нужно перечитать. undefined: это конец.
 */
export function nextPageParam(pages: readonly Transaction[][]): PageParam | undefined {
  if ((pages.at(-1)?.length ?? 0) < PAGE_SIZE) return undefined;
  const items = mergePages(pages);
  const last = items[items.length - 1];
  const loaded = items.filter(({ date }) => date === last.date).length;
  return { to: last.date, offset: Math.max(0, loaded - OVERLAP), anchorId: last.id };
}

export function groupByDay(items: readonly Transaction[], hasMore: boolean): DaySection[] {
  const days: { date: ISODate; totalCents: number; items: Transaction[] }[] = [];
  for (const item of items) {
    let day = days.at(-1);
    if (day?.date !== item.date) {
      day = { date: item.date, totalCents: 0, items: [] };
      days.push(day);
    }
    day.items.push(item);
    day.totalCents += item.type === 'income' ? item.amount_cents : -item.amount_cents;
  }
  return days.map((day, index) =>
    hasMore && index === days.length - 1 ? { ...day, totalCents: null } : day,
  );
}

export function operationSubtitle(note: string, source: Transaction['source']): string | undefined {
  const text = note.trim();
  if (source !== 'savings_spend') return text || undefined;
  return text ? `${text}, из копилки` : 'Из копилки';
}
