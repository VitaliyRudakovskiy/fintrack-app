import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';

/** Только для веба: в приложении к полю в фокусе прокручивает сама система. */
export function useRevealOnKeyboard(
  _target: RefObject<ComponentRef<typeof View> | null>,
  _error: object | null,
): void {}
