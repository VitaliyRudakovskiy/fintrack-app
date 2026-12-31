import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

type FormContainerProps = { children: ReactNode; style?: StyleProp<ViewStyle> };

export function FormContainer({ children, style }: FormContainerProps) {
  return <View style={style}>{children}</View>;
}
