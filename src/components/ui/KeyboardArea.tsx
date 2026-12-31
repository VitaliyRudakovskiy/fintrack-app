import { useEffect, useState, type ReactNode } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  type KeyboardEventName,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

type KeyboardAreaProps = {
  children: (keyboardOpen: boolean) => ReactNode;
  style?: StyleProp<ViewStyle>;
};

// События will есть только на iOS: там отступ меняется вместе с клавиатурой.
const SHOW: readonly KeyboardEventName[] = ['keyboardWillShow', 'keyboardDidShow'];
const HIDE: readonly KeyboardEventName[] = ['keyboardWillHide', 'keyboardDidHide'];

/** Область над экранной клавиатурой. Начинается от верхнего края окна, иначе отступ неверен. */
export function KeyboardArea({ children, style }: KeyboardAreaProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const subscriptions = [
      ...SHOW.map((event) => Keyboard.addListener(event, () => setOpen(true))),
      ...HIDE.map((event) => Keyboard.addListener(event, () => setOpen(false))),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);

  return (
    <KeyboardAvoidingView behavior="padding" style={style}>
      {children(open)}
    </KeyboardAvoidingView>
  );
}
