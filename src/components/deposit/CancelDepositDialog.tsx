import { useState } from 'react';

import { cancelDeposit } from '@/api/cancelDeposit';
import { currentSession } from '@/api/currentSession';
import { invalidateAfter } from '@/api/invalidate';
import { useMe } from '@/api/useMe';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useSnackbar } from '@/components/ui/Snackbar';
import { useToday } from '@/lib/useToday';

import { CANCEL_RESULT, cancelDepositText, type CancelRequest } from './cancelDepositText';

type CancelDepositDialogProps = {
  request: CancelRequest | null;
  onClose: () => void;
};

/** Вопрос об отмене пополнения и сама отмена. null: окна нет. */
export function CancelDepositDialog({ request, onClose }: CancelDepositDialogProps) {
  return request ? <Dialog request={request} onClose={onClose} /> : null;
}

function Dialog({ request, onClose }: { request: CancelRequest; onClose: () => void }) {
  const { show } = useSnackbar();
  const today = useToday();
  const own = useMe().data?.id === request.deposit.author_id;
  // Запрос из прежнего сеанса ушёл бы с токеном другого профиля.
  const [session] = useState(currentSession);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    if (currentSession() !== session) return;
    setLoading(true);
    setError(null);
    const outcome = await cancelDeposit(request.target);
    setLoading(false);
    if (outcome === 'signedOut' || currentSession() !== session) return;

    if (outcome === 'cancelled') {
      onClose();
      show({ tone: 'success', message: CANCEL_RESULT.cancelled });
    } else {
      setError(
        outcome === 'failed' ? 'Не удалось отменить. Попробуйте ещё раз' : CANCEL_RESULT[outcome],
      );
    }
    // И после ошибки: ответ мог потеряться, а отмена пройти.
    void invalidateAfter(request.target.kind);
  };

  return (
    <ConfirmDialog
      visible
      title="Отменить пополнение?"
      message={cancelDepositText(request, own, today)}
      confirmLabel="Отменить пополнение"
      confirmVariant="danger"
      cancelLabel="Оставить"
      onConfirm={confirm}
      onCancel={onClose}
      loading={loading}
      error={error}
    />
  );
}
