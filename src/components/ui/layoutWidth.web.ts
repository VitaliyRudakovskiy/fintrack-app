import type { ComponentRef } from 'react';
import type { LayoutChangeEvent, View } from 'react-native';

/** react-native-web округляет ширину до целого, и сумма шире строки на 0,4 получала многоточие. */
export function layoutWidth({ nativeEvent }: LayoutChangeEvent): number {
  const { target } = nativeEvent as unknown as { target: HTMLElement };
  return target.getBoundingClientRect().width;
}

export function widthBeforePaint(node: ComponentRef<typeof View> | null): number | undefined {
  return (node as unknown as HTMLElement | null)?.getBoundingClientRect().width;
}
