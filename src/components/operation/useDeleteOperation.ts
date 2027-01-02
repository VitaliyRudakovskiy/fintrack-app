import { useRef, useState } from 'react';

import { cancelOperation } from '@/api/cancelOperation';
import { ApiError } from '@/api/client';
import { currentSession } from '@/api/currentSession';
import { invalidateAfter } from '@/api/invalidate';
import type { Transaction } from '@/api/transactions';
import { useSnackbar } from '@/components/ui/Snackbar';
import { AFTER_CLOSE_MS, announce } from '@/lib/announce';

/** Удаляет записанную операцию. onDeleted: её больше нет, в том числе удалённой раньше. */
export function useDeleteOperation(operation: Transaction, onDeleted: () => void) {
  const { show } = useSnackbar();
  // Запрос из прежнего сеанса ушёл бы с токеном другого профиля.
  const [session] = useState(currentSession);
  const running = useRef(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    if (running.current || currentSession() !== session) return;
    running.current = true;
    setDeleting(true);
    setError(null);
    let outcome: 'done' | 'gone' | 'failed' = 'failed';
    let signedOut = false;
    try {
      outcome = await cancelOperation(operation);
    } catch (reason) {
      signedOut = reason instanceof ApiError && reason.status === 401;
    }
    running.current = false;
    setDeleting(false);
    if (signedOut || currentSession() !== session) return;

    if (outcome === 'failed') setError('Не удалось удалить. Попробуйте ещё раз');
    else onDeleted();
    if (outcome === 'done') announce('Операция удалена', AFTER_CLOSE_MS);
    if (outcome === 'gone') show({ tone: 'success', message: 'Операцию уже удалили' });
    // И после ошибки: ответ мог потеряться, а операция удалиться.
    void invalidateAfter(operation.source === 'savings_spend' ? 'savingsSpend' : 'transaction');
  };

  return { remove, deleting, error, clearError: () => setError(null) };
}
