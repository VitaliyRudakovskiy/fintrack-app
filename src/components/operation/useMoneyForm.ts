import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { useMoneyMutation, type MoneyState } from '@/api/useMoneyMutation';
import { useSnackbar } from '@/components/ui/Snackbar';
import { goBackOrHome } from '@/lib/navigation';
import type { MoneyInput } from '@/lib/pendingOperation';

import { moneyBanner, type FormKind, type MoneyBanner } from './moneyFormState';
import { useBlockClose } from './useBlockClose';

const PLACES = {
  transaction: { list: '/operations', other: '/deposit' },
  savingsSpend: { list: '/operations', other: '/deposit' },
  savingsDeposit: { list: '/savings', other: '/operation/new' },
} as const satisfies Record<FormKind, Record<string, string>>;

/** Отправка денежной формы: блокировка, полоса ошибки и закрытие после успеха. */
export function useMoneyForm<K extends FormKind>(kind: K, profileId: number | null) {
  const { submit, retry, discard, ...state } = useMoneyMutation(kind, profileId);
  const { status, operation } = state;
  const { show } = useSnackbar();
  const closed = useRef(false);
  const discarding = useRef(false);
  const running = useRef(false);
  const [lastResult, setLastResult] = useState<MoneyState>();
  const [repeating, setRepeating] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [finished, setFinished] = useState(false);
  // Другая открытая форма сбросит общий done, а эта ещё может уезжать с прежним вводом.
  if (status === 'done' && !finished) setFinished(true);

  useBlockClose(status === 'sending');

  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
    };
  }, []);

  useEffect(() => {
    if (status === 'done') goBackOrHome();
  }, [status]);

  const send = async (attempt: () => Promise<MoneyState>): Promise<MoneyState> => {
    setLastResult(undefined);
    const result = await attempt();
    if (!closed.current) {
      setLastResult(result);
    } else if (result.status === 'failed') {
      const banner = moneyBanner(kind, result, result);
      if (banner) show({ message: banner.text, tone: 'error' });
    }
    return result;
  };

  const repeat = async (): Promise<MoneyState | null> => {
    // Второй вызов вернулся бы сразу и снял бы признак повтора, который ещё идёт.
    if (running.current) return null;
    running.current = true;
    setRepeating(true);
    const result = await send(retry);
    running.current = false;
    setRepeating(false);
    return result;
  };

  const leave = async () => {
    // Второму вызову discard ответит false, хотя первый ещё удаляет запись.
    if (discarding.current) return;
    discarding.current = true;
    // Состояние освободится раньше, чем экран уедет: прежний ввод отпирать нельзя.
    setLeaving(true);
    if (await discard()) {
      router.dismissTo(PLACES[kind].list);
    } else {
      discarding.current = false;
      setLeaving(false);
      show({ message: 'Не получилось. Попробуйте ещё раз', tone: 'error' });
    }
  };

  const banner: MoneyBanner = moneyBanner(kind, state, lastResult);
  const actions = {
    retry: () => void repeat(),
    leave: () => void leave(),
    open: () => router.replace(PLACES[kind].other),
  };
  const busy = status === 'sending' || finished;
  const uncertain = status === 'noResponse' || status === 'expired';

  return {
    /** Ввод заперт: операция отправляется, записана, или её исход неизвестен. */
    locked: leaving || uncertain || busy,
    sending: busy,
    closeBlocked: busy,
    /** Операция, ради которой заперт ввод. */
    operation: busy || uncertain ? operation : null,
    /** Прежняя операция с неизвестным исходом: форма показывает её данные. */
    restored: uncertain ? operation : null,
    /** false: перечитанный баланс уже может включать эту операцию, «станет» посчитало бы её дважды. */
    showsNext: !leaving && !uncertain && !repeating && !finished,
    banner: banner && {
      message: banner.text,
      actionLabel: banner.action?.label,
      onAction: banner.action && actions[banner.action.kind],
    },
    /** Операцию можно отправить ещё раз, или такой повтор уже идёт. */
    canRepeat: banner?.action?.kind === 'retry' || (repeating && !finished),
    repeating,
    repeat,
    send: (input: MoneyInput<K>) => send(() => submit(input)),
    /** Ввод изменился: прежний отказ больше не относится к нему. */
    clearRefusal: () => setLastResult(undefined),
  };
}
