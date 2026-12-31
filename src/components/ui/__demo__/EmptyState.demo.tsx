import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { EmptyState } from '@/components/ui/EmptyState';
import { radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import type { DemoSection } from './types';

const HEIGHT = 300;

function EmptyStateDemo() {
  const { colors } = useTheme();
  const [calls, setCalls] = useState(0);
  const panel = [styles.panel, { backgroundColor: colors.surface }];

  return (
    <View style={styles.list}>
      <View style={panel}>
        <EmptyState
          icon="magnifying-glass"
          title="За эти даты ничего не нашлось"
          message="Уберите часть фильтров или выберите другой период."
          actionLabel="Сбросить фильтры"
          onAction={() => setCalls(calls + 1)}
        />
      </View>
      <View style={styles.sides}>
        <AppText variant="body">{`Нажато раз: ${calls}`}</AppText>
      </View>
      <View style={panel}>
        <EmptyState
          icon="magnifying-glass"
          title="За эти даты ничего не нашлось"
          message="Уберите часть фильтров или выберите другой период."
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing['space-12'],
    // Во всю ширину экрана, как на настоящих экранах.
    marginHorizontal: -spacing['space-20'],
  },
  sides: {
    paddingHorizontal: spacing['space-20'],
  },
  panel: {
    minHeight: HEIGHT,
    borderRadius: radius['r-control'],
  },
});

const section: DemoSection = {
  id: 'empty-state',
  title: 'EmptyState',
  Component: EmptyStateDemo,
};
export default section;
