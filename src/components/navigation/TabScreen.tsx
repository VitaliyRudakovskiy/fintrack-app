import type { ComponentProps } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '@/components/ui/Screen';
import { useSnackbarOffset } from '@/components/ui/Snackbar';
import { TAB_BAR_HEIGHT } from '@/components/ui/TabBar';

/** Экран над нижним меню: вырез снизу занимает само меню, сообщения стоят над ним. */
export function TabScreen(props: Omit<ComponentProps<typeof Screen>, 'bottomInset'>) {
  const insets = useSafeAreaInsets();
  useSnackbarOffset(TAB_BAR_HEIGHT + insets.bottom);

  return <Screen {...props} bottomInset={false} />;
}
