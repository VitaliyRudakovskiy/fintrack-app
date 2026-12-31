import { useEffect, type ComponentRef, type RefObject } from 'react';
import type { ScrollView } from 'react-native';

const DRAG_THRESHOLD = 5;

/** Прокрутка ряда мышью: пальцем браузер прокручивает сам. */
export function useDragScroll(ref: RefObject<ComponentRef<typeof ScrollView> | null>): void {
  useEffect(() => {
    const node = ref.current?.getScrollableNode() as unknown as HTMLElement | undefined;
    if (!node) return;

    let startX = 0;
    let startScroll = 0;
    let dragged = false;

    const move = (event: PointerEvent) => {
      const shift = event.clientX - startX;
      if (Math.abs(shift) > DRAG_THRESHOLD) dragged = true;
      if (dragged) node.scrollLeft = startScroll - shift;
    };

    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };

    const start = (event: PointerEvent) => {
      stop();
      dragged = false;
      const scrollable = node.scrollWidth > node.clientWidth;
      if (event.pointerType !== 'mouse' || event.button !== 0 || !scrollable) return;
      startX = event.clientX;
      startScroll = node.scrollLeft;
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', stop);
      window.addEventListener('pointercancel', stop);
    };

    // Иначе перетаскивание закончится нажатием на чип под курсором.
    const click = (event: MouseEvent) => {
      const byKeyboard = event.detail === 0;
      if (!dragged || byKeyboard) return;
      dragged = false;
      event.preventDefault();
      event.stopPropagation();
    };

    node.addEventListener('pointerdown', start);
    node.addEventListener('click', click, true);
    return () => {
      stop();
      node.removeEventListener('pointerdown', start);
      node.removeEventListener('click', click, true);
    };
  }, [ref]);
}

/** showsHorizontalScrollIndicator в react-native-web полосу не скрывает. */
export const dragScrollStyle: object = { scrollbarWidth: 'none', userSelect: 'none' };
