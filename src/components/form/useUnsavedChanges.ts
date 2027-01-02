import { useNavigation } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { useSession } from '@/api/session';
import { useBlockClose, type BlockedEvent } from '@/components/operation/useBlockClose';

type Action = BlockedEvent['data']['action'];

type FormState = {
  /** Введённое отличается от исходного. */
  changed: boolean;
  /** Запрос идёт: экран не закрывается и ни о чём не спрашивает. */
  sending: boolean;
  /** Терять больше нечего: сохранено, или сохранить уже нельзя. */
  released: boolean;
};

/** Не закрывает изменённую форму без вопроса. «Выйти» завершает то действие, которое её закрывало. */
export function useUnsavedChanges({ changed, sending, released }: FormState) {
  const navigation = useNavigation();
  const { status } = useSession();
  const [asking, setAsking] = useState(false);
  const [exit, setExit] = useState<Action | null>(null);
  const blocked = useRef<Action | null>(null);

  // Сеанс закончился: вместо формы будет вход.
  const holding = changed && !released && !exit && status === 'signedIn';
  if (asking && !holding) setAsking(false);

  useBlockClose(sending || holding, ({ data }) => {
    if (sending) return;
    blocked.current = data.action;
    // «Назад» браузера доходит и сюда, поверх открытого окна: тогда оно закрывается.
    setAsking(!asking);
  });

  // Уйти можно только после того, как снята блокировка закрытия.
  useEffect(() => {
    if (exit) navigation.dispatch(exit);
  }, [exit, navigation]);

  return {
    visible: asking,
    onLeave: () => setExit(blocked.current),
    onStay: () => setAsking(false),
  };
}
