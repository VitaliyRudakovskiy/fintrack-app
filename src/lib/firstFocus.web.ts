import { useEffect, type RefObject } from 'react';

type Target = { focus: (options?: FocusOptions) => void };

/** Фокус при появлении. Возврат фокуса после закрытия остаётся за Modal: он запоминает его раньше. */
export function useFirstFocus(ref: RefObject<Target | null>): void {
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, [ref]);
}
