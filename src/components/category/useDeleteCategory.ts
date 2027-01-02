import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { deleteCategory, type Category } from '@/api/categories';
import { ApiError } from '@/api/client';
import { currentSession } from '@/api/currentSession';
import { invalidateAfter } from '@/api/invalidate';
import { queryKeys } from '@/api/keys';
import { AFTER_CLOSE_MS, announce } from '@/lib/announce';

const FAILED = 'Не удалось удалить. Попробуйте ещё раз';

/** Удаление категории, по которой не было операций. */
export function useDeleteCategory(category: Category | null) {
  const client = useQueryClient();
  // Запрос из прежнего сеанса ушёл бы с токеном другого профиля.
  const [session] = useState(currentSession);
  const [status, setStatus] = useState<'idle' | 'asking' | 'deleted' | 'inUse'>('idle');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ask = () => {
    setError(null);
    setStatus('asking');
  };

  const confirm = async () => {
    if (!category || currentSession() !== session) return;
    setLoading(true);
    setError(null);
    let failure: unknown = null;
    try {
      await deleteCategory(category.id);
    } catch (reason) {
      failure = reason;
    }
    const code = failure instanceof ApiError ? failure.status : null;
    setLoading(false);
    if (code === 401 || currentSession() !== session) return;

    if (code === 409) {
      setStatus('inUse');
      return;
    }
    // 404: её уже удалил второй человек.
    if (failure && code !== 404) setError(FAILED);
    else {
      client.setQueryData<Category[]>(queryKeys.categories, (list) =>
        list?.filter(({ id }) => id !== category.id),
      );
      setStatus('deleted');
      announce('Категория удалена', AFTER_CLOSE_MS);
    }
    // И после ошибки: ответ мог потеряться, а удаление пройти.
    void invalidateAfter('category', client);
  };

  return {
    ask,
    asking: status === 'asking',
    deleted: status === 'deleted',
    /** По категории были операции: ни удалить её, ни сменить тип нельзя. */
    inUse: status === 'inUse',
    dialog: {
      visible: status === 'asking',
      title: `Удалить категорию «${category?.name ?? ''}»?`,
      message: 'Она пропадёт у вас двоих.',
      confirmLabel: 'Удалить',
      confirmVariant: 'danger',
      cancelLabel: 'Оставить',
      onConfirm: confirm,
      onCancel: () => setStatus('idle'),
      loading,
      error,
    } as const,
  };
}
