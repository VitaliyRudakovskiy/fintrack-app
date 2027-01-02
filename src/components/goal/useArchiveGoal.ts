import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { closeGoal } from '@/api/closeGoal';
import { currentSession } from '@/api/currentSession';
import type { Goal } from '@/api/goals';
import { invalidateAfter } from '@/api/invalidate';
import { queryKeys } from '@/api/keys';
import { LOST_GOAL } from '@/components/operation/moneyFormState';
import type { ReadFresh } from '@/components/operation/useFreshRead';
import { useSnackbar } from '@/components/ui/Snackbar';
import { formatMoney } from '@/lib/money';

const ERRORS = {
  noResponse: 'Нет ответа. Проверьте цель, прежде чем повторять',
  failed: 'Не удалось закрыть цель. Попробуйте ещё раз',
  changed: 'Сумма изменилась. Проверьте её и подтвердите ещё раз',
} as const;

function messageOf({ current_cents: cents }: Goal): string {
  if (cents === 0) return 'Денег в цели нет. После закрытия открыть её снова нельзя';
  return [
    `${formatMoney(cents)} спишутся как потраченные. В отчёт сумма не попадёт.`,
    'Не записывайте покупку ещё и расходом: деньги спишутся дважды. Открыть цель снова нельзя.',
  ].join('\n\n');
}

/** Закрытие цели: ask перечитывает её и открывает окно, dialog — свойства окна. */
export function useArchiveGoal(id: number, readFresh: ReadFresh<Goal>) {
  const client = useQueryClient();
  const { show } = useSnackbar();
  const queryKey = queryKeys.goals.detail(id);
  // Запрос из прежнего сеанса ушёл бы с токеном другого профиля.
  const [session] = useState(currentSession);
  /** Цель, которую человек видит в окне: её сумма и уйдёт на сервер. */
  const [shown, setShown] = useState<Goal | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Ответа на своё закрытие не было: найдя цель закрытой, нельзя говорить, что её закрыл другой. */
  const unsure = useRef(false);
  const sayAlready = () => {
    if (!unsure.current) show({ tone: 'error', message: LOST_GOAL.closed });
  };

  const ask = () =>
    readFresh((goal) => {
      if (goal.status === 'archived') {
        sayAlready();
        return;
      }
      setError(null);
      setShown(goal);
    });

  const confirm = async () => {
    if (!shown || currentSession() !== session) return;
    setLoading(true);
    setError(null);
    const outcome = await closeGoal(id, shown.current_cents);
    const current = currentSession() === session;
    if (current && 'goal' in outcome) {
      // Запрос, начатый раньше, вернул бы на экран прежнюю цель.
      await client.cancelQueries({ queryKey, exact: true });
      client.setQueryData(queryKey, outcome.goal);
    }
    setLoading(false);
    if (!current || outcome.status === 'signedOut') return;

    if (outcome.status === 'changed') {
      setShown(outcome.goal);
      setError(ERRORS.changed);
    } else if (outcome.status === 'failed' || outcome.status === 'noResponse') {
      if (outcome.status === 'noResponse') unsure.current = true;
      setError(ERRORS[outcome.status]);
    } else {
      // gone: об удалении скажет сам экран, когда обновится.
      setShown(null);
      if (outcome.status === 'already') sayAlready();
    }
    // И после ошибки: закрытие могло пройти позже проверки.
    void invalidateAfter('goalArchive');
  };

  return {
    ask,
    dialog: {
      visible: shown !== null,
      title: `Закрыть цель «${shown?.name ?? ''}»?`,
      message: shown ? messageOf(shown) : '',
      confirmLabel: 'Закрыть цель',
      confirmVariant: 'danger',
      cancelLabel: 'Оставить открытой',
      onConfirm: confirm,
      onCancel: () => setShown(null),
      loading,
      error,
    } as const,
  };
}
