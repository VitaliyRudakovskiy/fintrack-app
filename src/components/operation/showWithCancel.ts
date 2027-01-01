import { currentSession } from '@/api/currentSession';
import { invalidateAfter, type WriteKind } from '@/api/invalidate';
import type { useSnackbar } from '@/components/ui/Snackbar';

export type Show = Pick<ReturnType<typeof useSnackbar>, 'show'>;

type Recorded = {
  message: string;
  /** Что обновить после отмены. */
  kind: WriteKind;
  /** Сеанс, в котором записали. */
  session: object;
  /** Итог для человека; null: сеанс закончился, сообщать некому. */
  cancel: () => Promise<{ tone: 'success' | 'error'; message: string } | null>;
};

/** Сообщение о записи с кнопкой «Отменить»: она действует один раз и только в том же сеансе. */
export function showWithCancel({ show }: Show, { message, kind, session, cancel }: Recorded): void {
  const isCurrent = () => currentSession() === session;
  if (!isCurrent()) return;

  const run = async () => {
    const result = await cancel();
    if (!isCurrent() || !result) return;
    show(result);
    // И после ошибки: ответ мог потеряться, а отмена пройти.
    void invalidateAfter(kind);
  };

  let cancelling: Promise<void> | undefined;
  show({
    tone: 'success',
    message,
    actionLabel: 'Отменить',
    onAction: () => {
      // Запрос ушёл бы с токеном другого профиля.
      if (!isCurrent()) return;
      return (cancelling ??= run());
    },
  });
}
