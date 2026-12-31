import type { ComponentRef } from 'react';
import type { LayoutChangeEvent, View } from 'react-native';

export function layoutWidth({ nativeEvent }: LayoutChangeEvent): number {
  return nativeEvent.layout.width;
}

/** Здесь ширину сообщает только onLayout. */
export function widthBeforePaint(_node: ComponentRef<typeof View> | null): number | undefined {
  return undefined;
}
