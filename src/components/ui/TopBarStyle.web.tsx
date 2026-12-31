import { useIsFocused } from 'expo-router';

import type { HexColor } from '@/theme/colors';

/** Цвет панели браузера. React сам переносит meta в head и убирает её вместе с экраном. */
export function TopBarStyle({ color }: { color: HexColor }) {
  if (!useIsFocused()) return null;
  return <meta name="theme-color" content={color} />;
}
