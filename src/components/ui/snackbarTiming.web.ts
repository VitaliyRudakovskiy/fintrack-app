import { useRef, useState } from 'react';

const SHOW_MS = 6000;
/** После касания браузер ставит фокус с задержкой. */
const POINTER_FOCUS_MS = 700;

/** Браузер не сообщает о программе озвучивания, поэтому срок один. */
export async function showTime(): Promise<number> {
  return SHOW_MS;
}

type Pointer = { nativeEvent: Pick<PointerEvent, 'pointerType'> };
type Timed = { timeStamp: number };

/** Пока на сообщении курсор или фокус, оно не исчезает. */
export function useHold() {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const pointerAt = useRef(-Infinity);

  return {
    held: hovered || focused,
    holdProps: {
      // После касания браузер не сообщил бы об уходе курсора, и отсчёт не начался бы.
      onPointerEnter: ({ nativeEvent }: Pointer) =>
        setHovered(nativeEvent.pointerType === 'mouse'),
      onPointerLeave: () => setHovered(false),
      onPointerDown: ({ timeStamp }: Timed) => {
        pointerAt.current = timeStamp;
      },
      // Нажатая кнопка держит фокус и дальше: после отказа сообщение осталось бы навсегда.
      onFocus: ({ timeStamp }: Timed) =>
        setFocused(timeStamp - pointerAt.current > POINTER_FOCUS_MS),
      onBlur: () => setFocused(false),
    },
  };
}
