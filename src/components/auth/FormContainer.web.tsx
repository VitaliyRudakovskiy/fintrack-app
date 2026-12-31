import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

type FormContainerProps = { children: ReactNode; style?: StyleProp<ViewStyle> };

/** Без form менеджер паролей не связывает логин с паролем. Отправку делает сам экран. */
export function FormContainer({ children, style }: FormContainerProps) {
  return (
    // Своя отправка формы перезагрузила бы страницу и вынесла пароль в адрес.
    <form onSubmit={(event) => event.preventDefault()}>
      <View style={style}>{children}</View>
    </form>
  );
}
