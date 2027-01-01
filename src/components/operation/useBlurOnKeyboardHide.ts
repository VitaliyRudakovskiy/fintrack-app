import { useEffect } from 'react';
import { Keyboard } from 'react-native';

/** «Назад» на Android прячет клавиатуру, а фокус в поле остаётся: снимает его. */
export function useBlurOnKeyboardHide(focused: boolean): void {
  useEffect(() => {
    if (!focused) return;
    const subscription = Keyboard.addListener('keyboardDidHide', () => Keyboard.dismiss());
    return () => subscription.remove();
  }, [focused]);
}
