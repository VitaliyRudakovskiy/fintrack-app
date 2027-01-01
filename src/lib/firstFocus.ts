import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';

/** Только для веба: в приложении фокус в окно переводит система. */
export function useFirstFocus(
  _ref: RefObject<ComponentRef<typeof View> | null>,
  _shown: boolean,
): void {}
