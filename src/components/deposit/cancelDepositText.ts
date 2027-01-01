import type { CancelTarget } from '@/api/cancelDeposit';
import type { Deposit } from '@/api/deposits';
import { LOST_GOAL } from '@/components/operation/moneyFormState';
import { formatDay, toMinskDate, type ISODate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';

/** Исход отмены, который не зависит от места, где её нажали. */
export const CANCEL_RESULT = {
  cancelled: 'Пополнение отменено',
  spent: 'Деньги из копилки уже потрачены',
  archived: LOST_GOAL.closed,
} as const;

export type CancelRequest = {
  target: CancelTarget;
  deposit: Deposit;
  /** Название цели или «Копилка». */
  name: string;
  /** Сколько там сейчас. */
  currentCents: number;
};

export function cancelDepositText(
  { target, deposit, name, currentCents }: CancelRequest,
  own: boolean,
  today: ISODate,
): string {
  const date = formatDay(toMinskDate(deposit.created_at), today);
  const owner = own ? 'на ваш баланс' : 'на баланс того, кто пополнял';
  const left = currentCents - deposit.amount_cents;
  const place = target.kind === 'goalDeposit' ? 'в цели' : 'в копилке';
  const rest = left < 0 ? '' : `, ${place} останется ${formatMoney(left)}`;
  return `${name}, ${date}. ${formatMoney(deposit.amount_cents)} вернутся ${owner}${rest}.`;
}
