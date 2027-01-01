import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { spacing } from '@/theme/layout';

const HEIGHT = 52;

type TabTitleProps = {
  children: string;
  /** Стоит у правого края, а если рядом не помещается, под названием. */
  right?: ReactNode;
};

/** Название раздела вверху экрана с меню. */
export function TabTitle({ children, right }: TabTitleProps) {
  return (
    <View style={styles.title}>
      <AppText variant="titleLarge" accessibilityRole="header">
        {children}
      </AppText>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: spacing['space-12'],
    minHeight: HEIGHT,
    paddingVertical: 4,
    paddingHorizontal: spacing['space-20'],
  },
});
