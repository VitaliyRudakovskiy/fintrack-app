import { router, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { invalidateAfter } from '@/api/invalidate';
import { useMoneyMutation, type MoneyState } from '@/api/useMoneyMutation';
import { useSnackbar } from '@/components/ui/Snackbar';
import { goBackOrHome } from '@/lib/navigation';
import type { MoneyInput, MoneyKind } from '@/lib/pendingOperation';
import type { PendingOperation } from '@/lib/pendingOperationStorage';

import { moneyBanner, type MoneyBanner } from './moneyFormState';
import { useBlockClose } from './useBlockClose';

/** Где проверить, записана ли операция. history: пополнения копилки или цели, а не накопления. */
function whereToCheck(kind: MoneyKind, operation: PendingOperation | null, history: boolean): Href {
  if (kind === 'transaction' || kind === 'savingsSpend') {
    const date = operation && 'date' in operation.body ? operation.body.date : null;
    return date ? { pathname: '/operations', params: { reveal: date } } : '/operations';
  }
  if (kind === 'openingBalance') return '/';
  if (!history || !operation) return '/savings';
  return operation.kind === 'goalDeposit'
    ? `/goals/${operation.goalId}/deposits`
    : '/savings/deposits';
}

/** Отправка денежной формы: блокировка, полоса ошибки и закрытие после успеха. */
export function useMoneyForm<K extends MoneyKind>(
  kind: K,
  profileId: number | null,
  /** Форму закрывают, а исход операции неизвестен. Без него она закрывается сразу. */
  onUnsureClose?: () => void,
) {
  const { submit, retry, discard, ...state } = useMoneyMutation(kind, profileId);
  const { status, operation } = state;
  const { show } = useSnackbar();
  const closed = useRef(false);
  const discarding = useRef(false);
  const running = useRef(false);
  const [lastResult, setLastResult] = useState<MoneyState>();
  const [repeating, setRepeating] = useState(false);
  const [leaving, setLeaving] = useState(false);
  /** Операция забыта, дальше её список. */
  const [left, setLeft] = useState<Href | null>(null);
  const [finished, setFinished] = useState(false);
  // Другая открытая форма сбросит общий done, а эта ещё может уезжать с прежним вводом.
  if (status === 'done' && !finished) setFinished(true);

  const banner: MoneyBanner = moneyBanner(kind, state, lastResult);
  const repeatable = banner?.action?.kind === 'retry';
  const unsure = repeatable && !repeating && onUnsureClose !== undefined;
  useBlockClose(status === 'sending' || unsure, unsure ? onUnsureClose : undefined);

  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
    };
  }, []);

  useEffect(() => {
    if (status === 'done') goBackOrHome();
  }, [status]);

  // Уйти можно только после того, как снята блокировка закрытия.
  useEffect(() => {
    if (left) router.dismissTo(left);
  }, [left]);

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
    if (running.current || discarding.current) return null;
    running.current = true;
    setRepeating(true);
    const result = await send(retry);
    running.current = false;
    setRepeating(false);
    return result;
  };

  /** Забывает операцию и открывает список; false: не получилось, null: уже выполняется. */
  const leave = async (history = false): Promise<boolean | null> => {
    // Второму вызову discard ответит false, хотя первый ещё удаляет запись.
    if (discarding.current) return null;
    discarding.current = true;
    // Состояние освободится раньше, чем экран уедет: прежний ввод отпирать нельзя.
    setLeaving(true);
    const list = whereToCheck(kind, operation, history);
    const forgotten = await discard();
    if (forgotten) {
      // Операция могла записаться уже после прошлого обновления.
      void invalidateAfter(kind);
      setLeft(list);
    } else {
      discarding.current = false;
      setLeaving(false);
    }
    return forgotten;
  };

  const act = (action: NonNullable<NonNullable<MoneyBanner>['action']>) => {
    if (action.kind === 'open') router.replace(action.path);
    else actions[action.kind]();
  };
  const actions = {
    retry: () => void repeat(),
    leave: () =>
      void leave().then((left) => {
        if (left === false) show({ message: 'Не получилось. Попробуйте ещё раз', tone: 'error' });
      }),
  };
  const action = banner?.action;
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
      actionLabel: action?.label,
      actionSpoken: action && 'spoken' in action ? action.spoken : undefined,
      onAction: action && (() => act(action)),
    },
    /** Чем закончилась последняя попытка, если её отклонили и ввод с тех пор не менялся. */
    refusal: lastResult?.status === 'failed' ? lastResult.error : null,
    /** Операцию можно отправить ещё раз, или такой повтор уже идёт. */
    canRepeat: repeatable || (repeating && !finished),
    /** Закрыть форму сразу нельзя: вызовется onUnsureClose. */
    unsure,
    repeating,
    repeat,
    leave,
    send: (input: MoneyInput<K>) => send(() => submit(input)),
    /** Ввод изменился: прежний отказ больше не относится к нему. */
    clearRefusal: () => setLastResult(undefined),
  };
}
