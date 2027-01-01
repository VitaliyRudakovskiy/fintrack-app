import { useEffect, type ComponentRef, type RefObject } from 'react';
import type { View } from 'react-native';

/**
 * Держит поле пароля, ошибку и кнопку над экранной клавиатурой, пока фокус в поле этой формы.
 * Если всё вместе не помещается, видимым остаётся поле. Новую ошибку показывает и без фокуса.
 */
export function useRevealOnKeyboard(
  target: RefObject<ComponentRef<typeof View> | null>,
  error: object | null,
): void {
  useEffect(() => {
    let frame = 0;

    const reveal = () => {
      cancelAnimationFrame(frame);
      // К следующему кадру KeyboardArea уже уменьшит область прокрутки.
      frame = requestAnimationFrame(() => {
        const node = target.current as unknown as HTMLElement | null;
        const field = document.activeElement;
        if (!node || !field?.matches('input') || !node.closest('form')?.contains(field)) return;
        node.scrollIntoView({ block: 'nearest' });
        field.scrollIntoView({ block: 'nearest' });
      });
    };

    document.addEventListener('focusin', reveal);
    window.visualViewport?.addEventListener('resize', reveal);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('focusin', reveal);
      window.visualViewport?.removeEventListener('resize', reveal);
    };
  }, [target]);

  useEffect(() => {
    if (!error) return;
    const node = target.current as unknown as HTMLElement | null;
    node?.scrollIntoView({ block: 'nearest' });
  }, [target, error]);
}
