import {
  formatDayMonth,
  formatFullDate,
  monthOf,
  monthRange,
  type ISODate,
  type Month,
  type Period,
} from '@/lib/dates';

/** Месяц, если период равен ему целиком. */
export function selectedMonth({ from, to }: Period): Month | null {
  const month = monthOf(from);
  const range = monthRange(month.year, month.month);
  return range.from === from && range.to === to ? month : null;
}

export function isFutureMonth({ year, month }: Month, today: ISODate): boolean {
  return monthRange(year, month).from > today;
}

export function dateFieldLabel(date: ISODate, today: ISODate): string {
  return monthOf(date).year === monthOf(today).year ? formatDayMonth(date) : formatFullDate(date);
}
