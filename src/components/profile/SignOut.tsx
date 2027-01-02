import { useState } from 'react';

import { useSession } from '@/api/session';
import { useMe } from '@/api/useMe';
import { findPendingOperation } from '@/api/useMoneyMutation';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ListRow } from '@/components/ui/ListRow';

const WARNING = 'Последняя запись могла не сохраниться. Проверьте список операций.';

/** Строка «Выйти» и её окно. Переход на вход делает навигатор, когда сеанс закончится. */
export function SignOut() {
  const { logoutAndSignOut } = useSession();
  const profileId = useMe().data?.id;
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const ask = async () => {
    // Без профиля не узнать, есть ли его запись.
    const read = profileId === undefined ? null : await findPendingOperation(profileId);
    const uncertain = !read || read.status === 'ok' || read.status === 'unavailable';
    setMessage(uncertain ? WARNING : '');
  };

  const confirm = async () => {
    setLoading(true);
    await logoutAndSignOut();
    setLoading(false);
  };

  return (
    <>
      <ListRow icon="sign-out" tone="danger" title="Выйти" onPress={ask} />
      <ConfirmDialog
        visible={message !== null}
        title="Выйти из аккаунта?"
        message={message ?? ''}
        confirmLabel="Выйти"
        confirmVariant="danger"
        cancelLabel="Остаться"
        onConfirm={confirm}
        onCancel={() => setMessage(null)}
        loading={loading}
      />
    </>
  );
}
