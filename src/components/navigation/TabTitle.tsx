import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { spacing } from '@/theme/layout';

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
    padding: spacing['space-20'],
  },
});
