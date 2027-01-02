import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

type UnsavedDialogProps = { visible: boolean; onLeave: () => void; onStay: () => void };

export function UnsavedDialog({ visible, onLeave, onStay }: UnsavedDialogProps) {
  return (
    <ConfirmDialog
      visible={visible}
      title="Выйти без сохранения?"
      message=""
      confirmLabel="Выйти"
      confirmVariant="danger"
      cancelLabel="Остаться"
      onConfirm={onLeave}
      onCancel={onStay}
      screenHoldsBack
    />
  );
}
