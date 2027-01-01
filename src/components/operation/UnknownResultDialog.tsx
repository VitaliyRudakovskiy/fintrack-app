import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

import type { FormInput } from './operationDraft';

const TEXTS = {
  expense: { title: 'Расход мог записаться', name: 'расход' },
  income: { title: 'Доход мог записаться', name: 'доход' },
} as const;

type UnknownResultDialogProps = {
  visible: boolean;
  type: Extract<FormInput, { kind: 'transaction' }>['body']['type'];
  onRepeat: () => void;
  onOpenList: () => void;
  /** Закрыть окно и остаться в форме. */
  onDismiss: () => void;
  failed: boolean;
};

/** Человек закрывает форму, а результат отправки неизвестен: второй раз вводить операцию нельзя. */
export function UnknownResultDialog({
  visible,
  type,
  onRepeat,
  onOpenList,
  onDismiss,
  failed,
}: UnknownResultDialogProps) {
  const { title, name } = TEXTS[type];
  return (
    <ConfirmDialog
      visible={visible}
      title={title}
      message={`Сервер не ответил, поэтому результат неизвестен. Проверьте список, прежде чем вводить ${name} ещё раз. Повтор не спишет деньги дважды.`}
      confirmLabel="Повторить"
      confirmVariant="primary"
      cancelLabel="Открыть операции"
      onConfirm={onRepeat}
      onCancel={onOpenList}
      onDismiss={onDismiss}
      screenHoldsBack
      error={failed ? 'Не удалось открыть. Попробуйте ещё раз' : null}
    />
  );
}
