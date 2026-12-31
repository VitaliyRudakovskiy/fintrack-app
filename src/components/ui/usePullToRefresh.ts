import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

import { isPull, REFRESH_THRESHOLD } from './pullToRefresh';

/** Дрожание пальца при нажатии. До этого порога движение остаётся браузеру. */
const TOUCH_SLOP = 4;
/** Дрожание руки при щелчке мышью. */
const MOUSE_SLOP = 5;
const FIELDS = 'input, textarea, select, [contenteditable]';

type PullCallbacks = {
  refreshing: boolean;
  /** Без него жеста нет. */
  onRefresh?: () => void;
  onMove: (distance: number) => void;
  /** Палец поднят, до конца протянуто или нет. */
  onEnd: () => void;
};

type Point = { clientX: number; clientY: number };

/** Только для веба. Протяжка вниз от начала прокрутки: пальцем и, для компьютера, мышью. */
export function usePullToRefresh(
  scrollable: RefObject<HTMLElement | null>,
  callbacks: PullCallbacks,
): void {
  const latest = useRef(callbacks);
  useLayoutEffect(() => {
    latest.current = callbacks;
  });

  const enabled = callbacks.onRefresh !== undefined;

  useEffect(() => {
    const node = scrollable.current;
    if (!node || !enabled) return;

    let from: Point | null = null;
    let distance = 0;
    let pulling = false;
    let clickAfterPull = false;

    const begin = (point: Point) => {
      pulling = false;
      distance = 0;
      from = node.scrollTop <= 0 && !latest.current.refreshing ? point : null;
    };

    /** true: движение принадлежит жесту. */
    const move = (point: Point, slop: number): boolean => {
      if (!from) return false;
      const dx = point.clientX - from.clientX;
      const dy = point.clientY - from.clientY;
      if (!pulling) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) <= slop) return false;
        // Направление решает первое движение за порогом: потом браузер прокрутку уже не отдаст.
        if (!isPull(dx, dy)) {
          from = null;
          return false;
        }
        pulling = true;
      }
      distance = dy;
      latest.current.onMove(distance);
      return true;
    };

    const end = (completed: boolean) => {
      const { refreshing, onRefresh, onEnd } = latest.current;
      const wasPulling = pulling;
      from = null;
      pulling = false;
      if (!wasPulling) return;
      onEnd();
      if (completed && !refreshing && distance >= REFRESH_THRESHOLD) onRefresh?.();
    };

    const touchStart = (event: TouchEvent) => {
      if (event.touches.length === 1) begin(event.touches[0]);
      else end(false);
    };
    const touchMove = (event: TouchEvent) => {
      if (move(event.touches[0], TOUCH_SLOP) && event.cancelable) event.preventDefault();
    };
    const touchEnd = () => end(true);
    const touchCancel = () => end(false);

    const mouseMove = (event: MouseEvent) => {
      // Кнопку отпустили за окном, mouseup сюда не пришёл.
      if ((event.buttons & 1) === 0) {
        releaseMouse();
        end(false);
        return;
      }
      const wasPulling = pulling;
      if (!move(event, MOUSE_SLOP) || wasPulling) return;
      clickAfterPull = true;
      node.style.userSelect = 'none';
      window.getSelection()?.removeAllRanges();
    };
    const releaseMouse = () => {
      window.removeEventListener('mousemove', mouseMove);
      window.removeEventListener('mouseup', mouseUp);
      node.style.userSelect = '';
    };
    const mouseUp = () => {
      releaseMouse();
      end(true);
    };
    const mouseDown = (event: MouseEvent) => {
      clickAfterPull = false;
      const target = event.target as Element;
      const onScrollbar =
        event.clientX > node.getBoundingClientRect().left + node.clientWidth;
      if (event.button !== 0 || onScrollbar || target.closest(FIELDS)) return;
      releaseMouse();
      begin(event);
      window.addEventListener('mousemove', mouseMove);
      window.addEventListener('mouseup', mouseUp);
    };
    // Иначе протяжка мышью закончится нажатием на кнопку под курсором.
    const click = (event: MouseEvent) => {
      const byKeyboard = event.detail === 0;
      if (!clickAfterPull || byKeyboard) return;
      clickAfterPull = false;
      event.preventDefault();
      event.stopPropagation();
    };

    node.addEventListener('touchstart', touchStart, { passive: true });
    node.addEventListener('touchmove', touchMove, { passive: false });
    node.addEventListener('touchend', touchEnd);
    node.addEventListener('touchcancel', touchCancel);
    node.addEventListener('mousedown', mouseDown);
    node.addEventListener('click', click, true);
    return () => {
      releaseMouse();
      node.removeEventListener('touchstart', touchStart);
      node.removeEventListener('touchmove', touchMove);
      node.removeEventListener('touchend', touchEnd);
      node.removeEventListener('touchcancel', touchCancel);
      node.removeEventListener('mousedown', mouseDown);
      node.removeEventListener('click', click, true);
    };
  }, [scrollable, enabled]);
}
