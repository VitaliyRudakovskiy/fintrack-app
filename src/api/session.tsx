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

import { onPageReturn } from '@/lib/pageReturn';
import { getItem, removeItem, setItem } from '@/lib/storage';
import { onStorageChange } from '@/lib/storageChange';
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
type Leaving = {
  token: string | null;
  promise: Promise<void>;
  /** keepPending: в хранилище уже новый сеанс, и незавершённая операция может быть его. */
  stopWaiting: (keepPending?: boolean) => void;
};

const SessionContext = createContext<Session | null>(null);

// Токен нужен запросам раньше, чем React перерисует экран, поэтому живёт вне состояния.
let token: string | null = null;
setTokenGetter(() => token);

/**
 * Что лежало в хранилище, когда эта страница писала или читала его последний раз. Сравнивать с самим
 * token мало: он мог не сохраниться при входе. undefined: неизвестно.
 */
let knownStored: string | null | undefined;

async function readToken(): Promise<string | null | undefined> {
  const result = await getItem(STORAGE_KEYS.token);
  return result.ok ? result.value || null : undefined;
}

async function saveToken(next: string): Promise<void> {
  knownStored = undefined;
  knownStored = (await setItem(STORAGE_KEYS.token, next)) ? next : await readToken();
}

/** own: токен, с которым выходят. Токен, который успела записать другая вкладка, остаётся. */
async function removeToken(own: string | null): Promise<void> {
  const stored = await readToken();
  const foreign = stored && knownStored !== undefined && stored !== own && stored !== knownStored;
  if (foreign) return;
  if (!(await removeItem(STORAGE_KEYS.token))) await removeItem(STORAGE_KEYS.token);
}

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
  /** Прежний сеанс закрыт, в хранилище ждёт токен нового. */
  const [replaced, setReplaced] = useState(false);

  useEffect(() => {
    let active = true;
    void readToken().then((stored) => {
      if (!active) return;
      knownStored = stored;
      token = stored ?? null;
      setStatus(token ? 'signedIn' : 'signedOut');
    });
    return () => {
      active = false;
    };
  }, []);

  /** Хранилище не трогает: там может лежать токен уже другого сеанса. */
  const forgetSession = useCallback(
    (byServer: boolean) => {
      token = null;
      renewSession();
      setStatus('signedOut');
      setExpired(byServer);
      setReplaced(false);
      void queryClient.cancelQueries();
      queryClient.clear();
    },
    [queryClient],
  );

  const endSession = useCallback(
    async (byServer: boolean) => {
      const own = token;
      forgetSession(byServer);
      await inOrder(() => removeToken(own));
    },
    [forgetSession],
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

  // Выйти и войти могла другая страница приложения: соседняя вкладка или та, с которой вернулись.
  useEffect(() => {
    const check = async () => {
      const own = token;
      if (own === null) return;
      // По очереди: вход мог ещё не дописать свой токен.
      const stored = await inOrder(readToken);
      if (stored === undefined || token !== own) return;
      const changed = stored !== knownStored && stored !== own;
      knownStored = stored;
      if (!changed) return;
      const leave = leaving.current?.token === own ? leaving.current : null;
      forgetSession(false);
      setReplaced(stored !== null);
      leave?.stopWaiting(stored !== null);
    };
    const stops = [
      onPageReturn(() => void check()),
      onStorageChange(STORAGE_KEYS.token, () => void check()),
    ];
    return () => stops.forEach((stop) => stop());
  }, [forgetSession]);

  // Новый токен начинает действовать, только когда экраны прежнего профиля уже закрыты.
  useEffect(() => {
    if (!replaced) return;
    let active = true;
    void inOrder(readToken).then((stored) => {
      if (!active) return;
      setReplaced(false);
      if (!stored || token !== null) return;
      knownStored = stored;
      token = stored;
      renewSession();
      setStatus('signedIn');
    });
    return () => {
      active = false;
    };
  }, [replaced]);

  const logoutAndSignOut = useCallback(() => {
    const own = token;
    const previous = leaving.current;
    if (previous && (own === null || previous.token === own)) return previous.promise;

    let keep = false;
    let stopWaiting: Leaving['stopWaiting'] = () => {};
    const ended = new Promise<void>((resolve) => {
      stopWaiting = (keepPending = false) => {
        keep ||= keepPending;
        resolve();
      };
    });
    const leave = async () => {
      // После 401 кэш уже пуст.
      const profileId = queryClient.getQueryData<Profile>(queryKeys.me)?.id;
      await revokeToken(ended);
      if (keep) return;
      if (profileId !== undefined && !(await forgetPendingOperation(profileId))) {
        // Пока удаляли, мог начаться новый сеанс: запись может быть уже его.
        const signedInAgain = token !== null && token !== own;
        if (!signedInAgain) await forgetPendingOperation(profileId);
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
        await inOrder(() => saveToken(next));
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
