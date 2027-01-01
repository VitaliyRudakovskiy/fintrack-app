import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { getItem, removeItem, setItem } from '@/lib/storage';
import { STORAGE_KEYS } from '@/lib/storageKeys';

import type { Profile } from './auth';
import { onUnauthorized, setTokenGetter } from './client';
import { renewSession } from './currentSession';
import { queryKeys } from './keys';

export type SessionStatus = 'loading' | 'signedOut' | 'signedIn';

type Session = {
  status: SessionStatus;
  /** Сеанс завершил сервер, а не человек. */
  expired: boolean;
  signIn: (token: string, profile: Profile) => Promise<void>;
  /** Завершает сеанс на этом устройстве, на сервер не обращается. Повторный вызов безопасен. */
  signOut: () => Promise<void>;
};

const SessionContext = createContext<Session | null>(null);

// Токен нужен запросам раньше, чем React перерисует экран, поэтому живёт вне состояния.
let token: string | null = null;
setTokenGetter(() => token);

let lastWrite: Promise<unknown> = Promise.resolve();

/** По очереди: иначе поздняя запись вернула бы токен после выхода. */
function inOrder<T>(write: () => Promise<T>): Promise<T> {
  const result = lastWrite.then(write);
  // Без catch одна сбойная запись остановила бы все следующие.
  lastWrite = result.catch(() => {});
  return result;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<SessionStatus>('loading');
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    let active = true;
    void getItem(STORAGE_KEYS.token).then((result) => {
      if (!active) return;
      token = (result.ok && result.value) || null;
      setStatus(token ? 'signedIn' : 'signedOut');
    });
    return () => {
      active = false;
    };
  }, []);

  const endSession = useCallback(
    async (byServer: boolean) => {
      token = null;
      renewSession();
      setStatus('signedOut');
      setExpired(byServer);
      void queryClient.cancelQueries();
      queryClient.clear();
      await inOrder(
        async () => (await removeItem(STORAGE_KEYS.token)) || removeItem(STORAGE_KEYS.token),
      );
    },
    [queryClient],
  );

  // Второй 401 сюда не дойдёт: токена, с которым он ушёл, уже нет.
  useEffect(() => onUnauthorized(() => void endSession(true)), [endSession]);

  const session = useMemo<Session>(
    () => ({
      status,
      expired,
      signIn: async (next, profile) => {
        queryClient.clear();
        queryClient.setQueryData(queryKeys.me, profile);
        token = next;
        renewSession();
        setExpired(false);
        // Не сохранился: сеанс доживёт до перезапуска.
        await inOrder(() => setItem(STORAGE_KEYS.token, next));
        // За время записи могли выйти.
        if (token === next) setStatus('signedIn');
      },
      signOut: () => endSession(false),
    }),
    [status, expired, queryClient, endSession],
  );

  return <SessionContext value={session}>{children}</SessionContext>;
}

export function useSession(): Session {
  const session = use(SessionContext);
  if (!session) {
    throw new Error('useSession вызван вне SessionProvider');
  }
  return session;
}
