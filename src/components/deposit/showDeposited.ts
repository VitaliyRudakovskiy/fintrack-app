import { cancelDeposit, type CancelTarget } from '@/api/cancelDeposit';
import { LOST_GOAL } from '@/components/operation/moneyFormState';
import { showWithCancel, type Show } from '@/components/operation/showWithCancel';
import { formatMoney } from '@/lib/money';

const RESULTS = {
  cancelled: { tone: 'success', message: 'Пополнение отменено' },
  spent: { tone: 'error', message: 'Деньги из копилки уже потрачены' },
  archived: { tone: 'error', message: LOST_GOAL.closed },
  failed: { tone: 'error', message: 'Не удалось отменить. Попробуйте в списке пополнений' },
  signedOut: null,
} as const;

/** Сообщение о пополнении с отменой. session: сеанс, в котором его отправили. */
export function showDeposited(
  snackbar: Show,
  target: CancelTarget,
  amountCents: number,
  goalName: string | undefined,
  session: object,
): void {
  const name = target.kind === 'savingsDeposit' ? 'В копилку' : (goalName ?? 'Цель');
  showWithCancel(snackbar, {
    message: `${name}: ${formatMoney(amountCents)}`,
    kind: target.kind,
    session,
    cancel: async () => RESULTS[await cancelDeposit(target)],
  });
}
