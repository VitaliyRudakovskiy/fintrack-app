import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

const TEXTS = {
  expense: {
    title: 'Расход мог записаться',
    check: 'Проверьте список, прежде чем вводить расход ещё раз.',
    list: 'Открыть операции',
  },
  income: {
    title: 'Доход мог записаться',
    check: 'Проверьте список, прежде чем вводить доход ещё раз.',
    list: 'Открыть операции',
  },
  deposit: {
    title: 'Пополнение могло пройти',
    check: 'Проверьте список пополнений, прежде чем вводить пополнение ещё раз.',
    list: 'Открыть пополнения',
  },
} as const;

type UnknownResultDialogProps = {
  visible: boolean;
  type: keyof typeof TEXTS;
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
  const { title, check, list } = TEXTS[type];
  return (
    <ConfirmDialog
      visible={visible}
      title={title}
      message={`Сервер не ответил, поэтому результат неизвестен. ${check} Повтор не спишет деньги дважды.`}
      confirmLabel="Повторить"
      confirmVariant="primary"
      cancelLabel={list}
      onConfirm={onRepeat}
      onCancel={onOpenList}
      onDismiss={onDismiss}
      screenHoldsBack
      error={failed ? 'Не удалось открыть. Попробуйте ещё раз' : null}
    />
  );
}
