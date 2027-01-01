import { useNavigation, usePreventRemove } from 'expo-router';
import { useEffect } from 'react';

const stay = () => {};

/** Пока blocked, экран не закрывают ни кнопка «Назад», ни жест. */
export function useBlockClose(blocked: boolean): void {
  const navigation = useNavigation();
  usePreventRemove(blocked, stay);

  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !blocked });
  }, [navigation, blocked]);
}
