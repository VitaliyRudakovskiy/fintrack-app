import { useWindowDimensions } from 'react-native';

/** Во сколько раз система увеличила текст. Уменьшенный считается обычным. */
export const useFontScale = (): number => Math.max(1, useWindowDimensions().fontScale);

/** Ширина, с которой две кнопки ещё стоят в ряд: слова «Пополнить» и «Потратить» с полями. */
export function useButtonBasis(): number {
  const scale = useFontScale();
  return scale === 1 ? 132 : 90 * scale + 40;
}
