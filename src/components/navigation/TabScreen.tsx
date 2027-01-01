import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WakingNotice } from '@/components/status/WakingNotice';
import { Screen } from '@/components/ui/Screen';
import { useSnackbarOffset } from '@/components/ui/Snackbar';
import { TAB_BAR_HEIGHT } from '@/components/ui/TabBar';
import { spacing } from '@/theme/layout';

type TabScreenProps = Omit<ComponentProps<typeof Screen>, 'bottomInset' | 'status' | 'footer'> & {
  /** Данных ещё нет, а сервер долго молчит. */
  waking?: boolean;
};

/** Экран над нижним меню: вырез снизу занимает само меню, сообщения стоят над ним. */
export function TabScreen({ waking = false, ...props }: TabScreenProps) {
  const insets = useSafeAreaInsets();
  useSnackbarOffset(TAB_BAR_HEIGHT + insets.bottom);

  return (
    <Screen
      {...props}
      bottomInset={false}
      status={<WakingNotice visible={waking} style={styles.notice} />}
    />
  );
}

const styles = StyleSheet.create({
  notice: {
    paddingVertical: spacing['space-8'],
    paddingHorizontal: spacing['space-20'],
  },
});
