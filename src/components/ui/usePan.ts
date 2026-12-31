import { useLayoutEffect, useState } from 'react';
import { PanResponder, type PanResponderGestureState } from 'react-native';

/** Сдвиг от точки касания и скорость в px/мс. */
type Drag = Pick<PanResponderGestureState, 'dx' | 'dy' | 'vx' | 'vy'>;

type PanCallbacks = {
  /** До этого нажатие принадлежит кнопкам внутри области. */
  shouldStart: (drag: Drag) => boolean;
  onMove: (drag: Drag) => void;
  /** null: жест прервала система. */
  onEnd: (drag: Drag | null) => void;
};

function createPan() {
  let callbacks: PanCallbacks | undefined;
  let dragged = false;
  // Взяв жест, PanResponder обнуляет сдвиг: пройденное до этого надо прибавлять.
  let before = { dx: 0, dy: 0 };

  const fromTouch = ({ dx, dy, vx, vy }: Drag): Drag => ({
    dx: before.dx + dx,
    dy: before.dy + dy,
    vx,
    vy,
  });

  const end = (drag: Drag | null) => {
    // click от мыши приходит в той же задаче, что и отпускание.
    setTimeout(() => {
      dragged = false;
    }, 0);
    callbacks?.onEnd(drag);
  };

  const { panHandlers } = PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gesture) => {
      before = { dx: gesture.dx, dy: gesture.dy };
      return callbacks?.shouldStart(gesture) ?? false;
    },
    onPanResponderGrant: () => {
      dragged = true;
    },
    onPanResponderMove: (_event, gesture) => callbacks?.onMove(fromTouch(gesture)),
    onPanResponderRelease: (_event, gesture) => end(fromTouch(gesture)),
    onPanResponderTerminate: () => end(null),
  });

  return {
    panHandlers,
    update(next: PanCallbacks) {
      callbacks = next;
    },
    /** В вебе кнопка под курсором получает click и после протяжки: такое нажатие пропускать. */
    wasDragged: () => dragged,
  };
}

/** Протяжка области, внутри которой есть кнопки. */
export function usePan(callbacks: PanCallbacks) {
  // Один на всё время: новый PanResponder посреди жеста начал бы отсчёт сдвига заново.
  const [pan] = useState(createPan);

  useLayoutEffect(() => pan.update(callbacks));

  return pan;
}
