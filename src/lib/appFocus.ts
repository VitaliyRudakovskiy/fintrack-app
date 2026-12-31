import { focusManager } from '@tanstack/react-query';
import { AppState } from 'react-native';

/** Сообщает TanStack Query о возврате в приложение: своего события на Android и iOS у него нет. */
export function setupAppFocus(): void {
  focusManager.setEventListener((setFocused) => {
    const subscription = AppState.addEventListener('change', (state) => {
      setFocused(state === 'active');
    });
    return () => subscription.remove();
  });
}
