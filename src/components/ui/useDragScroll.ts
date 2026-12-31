import type { ComponentRef, RefObject } from 'react';
import type { ScrollView, ViewStyle } from 'react-native';

/** В приложении ряд прокручивается сам. */
export function useDragScroll(_ref: RefObject<ComponentRef<typeof ScrollView> | null>): void {}

export const dragScrollStyle: ViewStyle | undefined = undefined;
