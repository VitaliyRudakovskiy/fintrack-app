import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { getItem, removeItem, setItem } from '@/lib/storage';
import { STORAGE_KEYS } from '@/lib/storageKeys';

import { logout, type Profile } from './auth';
import { onUnauthorized, setTokenGetter } from './client';
import { renewSession } from './currentSession';
import { queryKeys } from './keys';
import { forgetPendingOperation } from './useMoneyMutation';

export type SessionStatus = 'loading' | 'signedOut' | 'signedIn';

type Session = {
  status: SessionStatus;
  /** Сеанс завершил сервер, а не человек. */
  expired: boolean;
  signIn: (token: string, profile: Profile) => Promise<void>;
  /** Завершает сеанс на этом устройстве, на сервер не обращается. Повторный вызов безопасен. */
  signOut: () => Promise<void>;
  /**
   * Выход человека: отзывает токен и стирает с устройства всё, что относится к профилю, кроме темы.
   * Без сети и при ошибке сервера выходит только на устройстве. Не отклоняется.
   */
  logoutAndSignOut: () => Promise<void>;
};

/** Спящий сервер отвечает до минуты, а выйти человек хочет сейчас. */
const LOGOUT_WAIT_MS = 10_000;

/** Выход из сеанса с этим токеном. */
type Leaving = { token: string | null; promise: Promise<void>; stopWaiting: () => void };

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

/** ended: сеанс кончился раньше, и ждать сервер незачем. */
async function revokeToken(ended: Promise<void>): Promise<void> {
  let timer: ReturnType<typeof setTimeout>;
  const waited = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, LOGOUT_WAIT_MS);
  });
  await Promise.race([waited, ended, logout().catch(() => {})]).finally(() => clearTimeout(timer));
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

  const leaving = useRef<Leaving | null>(null);

  // Второй 401 сюда не дойдёт: токена, с которым он ушёл, уже нет.
  // Во время выхода это не отказ сервера: «Войдите снова» человек не увидит.
  useEffect(
    () =>
      onUnauthorized(() => {
        const own = leaving.current?.token === token ? leaving.current : null;
        void endSession(own === null);
        own?.stopWaiting();
      }),
    [endSession],
  );

  const logoutAndSignOut = useCallback(() => {
    const own = token;
    const previous = leaving.current;
    if (previous && (own === null || previous.token === own)) return previous.promise;

    let stopWaiting = () => {};
    const ended = new Promise<void>((resolve) => {
      stopWaiting = resolve;
    });
    const leave = async () => {
      // После 401 кэш уже пуст.
      const profileId = queryClient.getQueryData<Profile>(queryKeys.me)?.id;
      await revokeToken(ended);
      if (profileId !== undefined && !(await forgetPendingOperation(profileId))) {
        // Пока удаляли, мог начаться новый сеанс: запись может быть уже его.
        const replaced = token !== null && token !== own;
        if (!replaced) await forgetPendingOperation(profileId);
      }
      if (token === own) await endSession(false);
    };
    const promise = leave().finally(() => {
      if (leaving.current?.promise === promise) leaving.current = null;
    });
    leaving.current = { token: own, promise, stopWaiting };
    return promise;
  }, [queryClient, endSession]);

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
      logoutAndSignOut,
    }),
    [status, expired, queryClient, endSession, logoutAndSignOut],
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
