import { cancelDeposit, type CancelTarget } from '@/api/cancelDeposit';
import { showWithCancel, type Show } from '@/components/operation/showWithCancel';
import { formatMoney } from '@/lib/money';

import { CANCEL_RESULT } from './cancelDepositText';

const RESULTS = {
  cancelled: { tone: 'success', message: CANCEL_RESULT.cancelled },
  spent: { tone: 'error', message: CANCEL_RESULT.spent },
  archived: { tone: 'error', message: CANCEL_RESULT.archived },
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
