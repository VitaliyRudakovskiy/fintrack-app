import { act, useEffect } from 'react';

type FocusEffect = () => void | (() => void);

const shown = new Set<FocusEffect>();
// Деревья прошлых тестов остаются смонтированными.
beforeEach(() => shown.clear());

/** Замена useFocusEffect: экран открыт, пока он смонтирован. */
export function useFocusEffectMock(effect: FocusEffect): void {
  useEffect(() => {
    shown.add(effect);
    const cleanup = effect();
    return () => {
      shown.delete(effect);
      cleanup?.();
    };
  }, [effect]);
}

/** Возврат на уже открытый экран. */
export const returnToScreen = () =>
  act(async () => {
    for (const effect of [...shown]) effect();
  });
