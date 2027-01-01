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

const currentHeight = () => window.innerHeight;

/** Область над экранной клавиатурой. Одни браузеры уменьшают под неё страницу, другие нет. */
export function KeyboardArea({ children, style }: KeyboardAreaProps) {
  const area = useRef<ComponentRef<typeof View>>(null);
  const inset = useSyncExternalStore(subscribe, currentInset, () => 0);
  const height = useSyncExternalStore(subscribe, currentHeight, () => 0);
  const lastHeight = useRef(height);

  useLayoutEffect(() => {
    const shrank = height < lastHeight.current;
    lastHeight.current = height;
    if (inset === 0 && !shrank) return;
    const node = area.current as unknown as HTMLElement | null;
    const field = document.activeElement;
    if (field && node?.contains(field)) field.scrollIntoView({ block: 'nearest' });
  }, [inset, height]);

  return (
    <View ref={area} style={[style, { paddingBottom: inset }]}>
      {children(inset > 0)}
    </View>
  );
}
