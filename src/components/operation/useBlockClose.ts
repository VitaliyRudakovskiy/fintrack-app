import { useNavigation, usePreventRemove } from 'expo-router';
import { useEffect } from 'react';

const stay = () => {};

/** Пока blocked, экран не закрывают ни кнопка «Назад», ни жест: вместо этого вызывается onBlocked. */
export function useBlockClose(blocked: boolean, onBlocked: () => void = stay): void {
  const navigation = useNavigation();
  usePreventRemove(blocked, onBlocked);

  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !blocked });
  }, [navigation, blocked]);
}
