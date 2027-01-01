import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useMe } from '@/api/useMe';
import { findPendingOperation } from '@/api/useMoneyMutation';

/** Здесь незавершённая операция видна и так, а поверх начатого ввода её не открывают. */
const FORMS = ['/operation/new', '/deposit'];
/** Формы без черновика: открытая поверх них операция увела бы от начатого ввода. */
const EDITING = /^\/(goals\/new|goals\/[^/]+\/edit|categories\/(?!presets$)[^/]+)$/;

/**
 * После запуска и после входа открывает форму с операцией, исход которой неизвестен.
 * Сам ничего не отправляет: форма восстановит запись, а повторит её человек.
 * С других форм ждёт ухода и читает хранилище заново: операцию могли уже завершить.
 */
export function PendingOperationGate() {
  const profileId = useMe().data?.id;
  const pathname = usePathname();
  const editing = EDITING.test(pathname);
  const checkedProfile = useRef<number | null>(null);
  const latestPath = useRef(pathname);
  useEffect(() => {
    latestPath.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (profileId === undefined || editing || checkedProfile.current === profileId) return;
    let active = true;
    void findPendingOperation(profileId).then((read) => {
      if (!active) return;
      checkedProfile.current = profileId;
      if (read.status !== 'ok' || FORMS.includes(latestPath.current)) return;
      const { kind } = read.operation;
      if (kind === 'transaction' || kind === 'savingsSpend') router.push('/operation/new');
    });
    return () => {
      active = false;
    };
  }, [profileId, editing]);

  return null;
}
