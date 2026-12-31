import { AndroidHaptics, performAndroidHapticsAsync } from 'expo-haptics';

/** Лёгкая вибрация нажатия клавиши. */
export function tapFeedback(): void {
  // Без вибромотора ввод должен работать как обычно.
  performAndroidHapticsAsync(AndroidHaptics.Keyboard_Tap).catch(() => {});
}
