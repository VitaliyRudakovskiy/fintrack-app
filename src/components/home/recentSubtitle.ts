import type { Transaction } from '@/api/transactions';
import { formatDay, type ISODate } from '@/lib/dates';
import { operationSubtitle } from '@/lib/operations';

/** «Обед, сегодня», «27 декабря» или «Из копилки, вчера»: заметка траты из копилки здесь не нужна. */
export function recentSubtitle(
  { note, source, date }: Pick<Transaction, 'note' | 'source' | 'date'>,
  today: ISODate,
): string {
  const text = operationSubtitle(source === 'savings_spend' ? '' : note, source);
  return text ? `${text}, ${formatDay(date, today)}` : formatDay(date, today, { capitalize: true });
}
