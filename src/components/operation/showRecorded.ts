import { cancelOperation } from '@/api/cancelOperation';
import { ApiError } from '@/api/client';
import { currentSession } from '@/api/currentSession';
import { invalidateAfter } from '@/api/invalidate';
import type { Transaction } from '@/api/transactions';
import type { useSnackbar } from '@/components/ui/Snackbar';
import { formatMoney } from '@/lib/money';

/** Сообщение о записанной операции с отменой. session: сеанс, в котором её отправили. */
export function showRecorded(
  { show }: Pick<ReturnType<typeof useSnackbar>, 'show'>,
  transaction: Transaction,
  categoryName: string | undefined,
  session: object,
): void {
  const isCurrent = () => currentSession() === session;
  if (!isCurrent()) return;

  const cancel = async () => {
    let error: unknown = null;
    try {
      await cancelOperation(transaction);
    } catch (reason) {
      error = reason;
    }
    if (!isCurrent() || (error instanceof ApiError && error.status === 401)) return;
    show(
      error
        ? { tone: 'error', message: 'Не удалось отменить. Удалите её в операциях' }
        : { tone: 'success', message: 'Операция отменена' },
    );
    void invalidateAfter(transaction.source === 'savings_spend' ? 'savingsSpend' : 'transaction');
  };

  let cancelling: Promise<void> | undefined;
  const amount = formatMoney(transaction.amount_cents);
  show({
    tone: 'success',
    message: `Записано: ${categoryName ? `${categoryName}, ` : ''}${amount}`,
    actionLabel: 'Отменить',
    onAction: () => {
      // Запрос ушёл бы с токеном другого профиля.
      if (!isCurrent()) return;
      return (cancelling ??= cancel());
    },
  });
}
