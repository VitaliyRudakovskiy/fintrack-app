import { useEffect, type RefObject } from 'react';

type Target = { focus: (options?: FocusOptions) => void };

/**
 * Фокус при появлении и ещё раз, когда Modal сообщил onShow: до этого фокус возвращает себе
 * окно под ним. Возврат фокуса после закрытия остаётся за Modal: он запоминает его раньше.
 */
export function useFirstFocus(ref: RefObject<Target | null>, shown: boolean): void {
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, [ref, shown]);
}
