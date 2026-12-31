import {
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type ComponentRef,
  type ReactNode,
} from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { keyboardInset } from './keyboardInset';

type KeyboardAreaProps = {
  children: (keyboardOpen: boolean) => ReactNode;
  style?: StyleProp<ViewStyle>;
};

function subscribe(onChange: () => void) {
  const { visualViewport } = window;
  visualViewport?.addEventListener('resize', onChange);
  visualViewport?.addEventListener('scroll', onChange);
  return () => {
    visualViewport?.removeEventListener('resize', onChange);
    visualViewport?.removeEventListener('scroll', onChange);
  };
}

const currentInset = () =>
  window.visualViewport ? keyboardInset(window.innerHeight, window.visualViewport) : 0;

/** Область над экранной клавиатурой: сам браузер страницу под неё не уменьшает. */
export function KeyboardArea({ children, style }: KeyboardAreaProps) {
  const area = useRef<ComponentRef<typeof View>>(null);
  const inset = useSyncExternalStore(subscribe, currentInset, () => 0);

  useLayoutEffect(() => {
    if (inset === 0) return;
    const node = area.current as unknown as HTMLElement | null;
    const field = document.activeElement;
    if (field && node?.contains(field)) field.scrollIntoView({ block: 'nearest' });
  }, [inset]);

  return (
    <View ref={area} style={[style, { paddingBottom: inset }]}>
      {children(inset > 0)}
    </View>
  );
}
