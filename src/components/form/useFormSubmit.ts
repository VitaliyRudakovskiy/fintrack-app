import { useEffect, useRef, useState } from 'react';

import { ApiError, NoResponseError } from '@/api/client';
import { useBlockClose } from '@/components/operation/useBlockClose';

/** unknown: ответа нет, запись могла пройти; refused: сервер её отклонил. */
export type SubmitFailure = { kind: 'refused' | 'unknown'; error: unknown };

function toFailure(error: unknown): SubmitFailure | null {
  // Сеанс кончился: дальше человек увидит вход, а не ошибку формы.
  if (error instanceof ApiError && error.status === 401) return null;
  const unknown =
    error instanceof NoResponseError || (error instanceof ApiError && error.status >= 500);
  return { kind: unknown ? 'unknown' : 'refused', error };
}

/**
 * Отправка не денежной формы. Пока идёт запрос, второй не начинается и экран не закрывается.
 * Сам запрос не повторяется: без ключа повтор создал бы вторую запись.
 */
export function useFormSubmit<Input, Saved>(
  onSubmit: (input: Input) => Promise<Saved>,
  onSaved: (saved: Saved) => void,
) {
  // Второе нажатие может прийти раньше перерисовки.
  const running = useRef(false);
  const [sending, setSending] = useState(false);
  const [saved, setSaved] = useState<{ value: Saved } | null>(null);
  const [failure, setFailure] = useState<SubmitFailure | null>(null);

  useBlockClose(sending);

  const finish = useRef(onSaved);
  useEffect(() => {
    finish.current = onSaved;
  });
  // Уйти можно только после того, как снята блокировка закрытия.
  useEffect(() => {
    if (saved) finish.current(saved.value);
  }, [saved]);

  const submit = async (input: Input): Promise<SubmitFailure | null> => {
    if (running.current) return null;
    running.current = true;
    setSending(true);
    setFailure(null);
    try {
      const value = await onSubmit(input);
      setSaved({ value });
      setSending(false);
      return null;
    } catch (error) {
      const next = toFailure(error);
      running.current = false;
      setFailure(next);
      setSending(false);
      return next;
    }
  };

  return {
    submit,
    /** Ввод заперт: запрос идёт или запись уже создана и экран закрывается. */
    busy: sending || saved !== null,
    failure,
    clearFailure: () => setFailure(null),
  };
}
