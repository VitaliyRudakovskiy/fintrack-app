import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useMe } from '@/api/useMe';
import { findPendingOperation } from '@/api/useMoneyMutation';

/** Здесь незавершённая операция видна и так, а поверх начатого ввода её не открывают. */
const FORMS = ['/operation/new', '/deposit'];

/**
 * После запуска и после входа открывает форму с операцией, исход которой неизвестен.
 * Сам ничего не отправляет: форма восстановит запись, а повторит её человек.
 */
export function PendingOperationGate() {
  const profileId = useMe().data?.id;
  const pathname = usePathname();
  const latestPath = useRef(pathname);
  useEffect(() => {
    latestPath.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (profileId === undefined) return;
    let active = true;
    void findPendingOperation(profileId).then((read) => {
      if (!active || read.status !== 'ok' || FORMS.includes(latestPath.current)) return;
      const { kind } = read.operation;
      if (kind === 'transaction' || kind === 'savingsSpend') router.push('/operation/new');
    });
    return () => {
      active = false;
    };
  }, [profileId]);

  return null;
}
