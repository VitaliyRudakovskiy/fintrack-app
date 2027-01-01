import { useEffect } from 'react';

import { keyboardInset } from '@/components/ui/keyboardInset';

/** Меньше занимают панели браузера, а не клавиатура. */
const KEYBOARD_MIN = 100;

/** Клавиатуру можно спрятать, не снимая фокус с поля: снимает его. */
export function useBlurOnKeyboardHide(focused: boolean): void {
  useEffect(() => {
    const { visualViewport } = window;
    if (!focused || !visualViewport) return;

    const isOpen = () => keyboardInset(window.innerHeight, visualViewport) > KEYBOARD_MIN;
    let wasOpen = isOpen();
    const check = () => {
      const open = isOpen();
      if (wasOpen && !open) (document.activeElement as HTMLElement | null)?.blur();
      wasOpen = open;
    };
    visualViewport.addEventListener('resize', check);
    return () => visualViewport.removeEventListener('resize', check);
  }, [focused]);
}
