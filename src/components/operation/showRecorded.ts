import { cancelOperation } from '@/api/cancelOperation';
import { ApiError } from '@/api/client';
import type { Transaction } from '@/api/transactions';
import { formatMoney } from '@/lib/money';

import { showWithCancel, type Show } from './showWithCancel';

/** Сообщение о записанной операции с отменой. session: сеанс, в котором её отправили. */
export function showRecorded(
  snackbar: Show,
  transaction: Transaction,
  categoryName: string | undefined,
  session: object,
): void {
  const amount = formatMoney(transaction.amount_cents);
  showWithCancel(snackbar, {
    message: `Записано: ${categoryName ? `${categoryName}, ` : ''}${amount}`,
    kind: transaction.source === 'savings_spend' ? 'savingsSpend' : 'transaction',
    session,
    cancel: async () => {
      try {
        await cancelOperation(transaction);
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        return { tone: 'error', message: 'Не удалось отменить. Удалите её в операциях' };
      }
      return { tone: 'success', message: 'Операция отменена' };
    },
  });
}
