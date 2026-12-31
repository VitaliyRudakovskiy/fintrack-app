import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { readableOn } from '@/lib/contrast';
import { onColor, type HexColor } from '@/theme/colors';

/** Значки статус-бара, которые видны на цвете верха экрана. */
export function TopBarStyle({ color }: { color: HexColor }) {
  // Скрытый экран под текущим остаётся смонтированным и перебивал бы его стиль.
  if (!useIsFocused()) return null;
  return <StatusBar style={readableOn(color) === onColor.light ? 'light' : 'dark'} />;
}
