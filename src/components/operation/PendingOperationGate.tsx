import { router, usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { useMe } from '@/api/useMe';
import { findPendingOperation } from '@/api/useMoneyMutation';
import { onPageReturn } from '@/lib/pageReturn';
import type { MoneyKind } from '@/lib/pendingOperation';

/** Формы, которые сами показывают незавершённую операцию своего вида. */
const FORM_OF = {
  transaction: '/operation/new',
  savingsSpend: '/operation/new',
  savingsDeposit: '/deposit',
  goalDeposit: '/deposit',
  openingBalance: null,
} as const satisfies Record<MoneyKind, string | null>;
const FORMS: readonly string[] = ['/operation/new', '/deposit'];
/** Формы без черновика: открытая поверх них операция увела бы от начатого ввода. */
const EDITING = /^\/(goals\/new|goals\/[^/]+\/edit|categories\/(?!presets$)[^/]+)$/;

/**
 * После запуска, входа и возврата на страницу открывает форму с операцией, исход которой неизвестен.
 * Сам ничего не отправляет: форма восстановит запись, а повторит её человек.
 * С других форм ждёт ухода и читает хранилище заново: операцию могли уже завершить.
 */
export function PendingOperationGate() {
  const profileId = useMe().data?.id;
  const pathname = usePathname();
  const editing = EDITING.test(pathname);
  const moneyForm = FORMS.includes(pathname) ? pathname : null;
  const checkedProfile = useRef<number | null>(null);
  const latestPath = useRef(pathname);
  useEffect(() => {
    latestPath.current = pathname;
  }, [pathname]);

  const [returns, setReturns] = useState(0);
  useEffect(
    () =>
      onPageReturn(() => {
        checkedProfile.current = null;
        setReturns((count) => count + 1);
      }),
    [],
  );

  useEffect(() => {
    if (profileId === undefined || editing || checkedProfile.current === profileId) return;
    let active = true;
    void findPendingOperation(profileId).then((read) => {
      if (!active) return;
      const form = read.status === 'ok' ? FORM_OF[read.operation.kind] : null;
      const path = latestPath.current;
      // Открыта денежная форма другого вида: в ней мог начаться ввод.
      if (form && form !== path && FORMS.includes(path)) return;
      checkedProfile.current = profileId;
      if (form && form !== path) router.push(form);
    });
    return () => {
      active = false;
    };
  }, [profileId, editing, moneyForm, returns]);

  return null;
}
