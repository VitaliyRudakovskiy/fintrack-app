import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { spacing } from '@/theme/layout';

const HEIGHT = 52;

/** Название раздела вверху экрана с меню. */
export function TabTitle({ children }: { children: string }) {
  return (
    <View style={styles.title}>
      <AppText variant="titleLarge" accessibilityRole="header">
        {children}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    justifyContent: 'center',
    minHeight: HEIGHT,
    paddingHorizontal: spacing['space-20'],
  },
});
