import { AccessibilityInfo } from 'react-native';

/** Панель уезжает 200 мс, и фокус возвращается на экран: сказанное раньше пропадёт. */
export const AFTER_CLOSE_MS = 400;

let timer: ReturnType<typeof setTimeout> | undefined;

/** Говорит то, чего на экране нет. Новое сообщение заменяет то, которое ещё ждёт. */
export function announce(text: string, delay = 0): void {
  clearTimeout(timer);
  timer = setTimeout(() => AccessibilityInfo.announceForAccessibility(text), delay);
}
