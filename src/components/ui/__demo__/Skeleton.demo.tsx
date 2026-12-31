import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Skeleton, SkeletonRows } from '@/components/ui/Skeleton';
import { radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import type { DemoSection } from './types';

const LAYERS = [
  { tone: 'surface', text: 'ink' },
  { tone: 'personal', text: 'on-personal' },
  { tone: 'savings', text: 'on-savings' },
  { tone: 'goal', text: 'on-goal' },
] as const;

const ROWS = [
  { title: 'Операции, 64', height: 64 },
  { title: 'Список, 56', height: 56 },
] as const;

function SkeletonDemo() {
  const { colors } = useTheme();

  return (
    <View style={styles.list}>
      {LAYERS.map(({ tone, text }) => (
        <View key={tone} style={[styles.layer, { backgroundColor: colors[tone] }]}>
          <AppText variant="headline" color={text}>
            {tone}
          </AppText>
          <Skeleton tone={tone} width="60%" height={44} />
          <Skeleton tone={tone} width={120} height={20} />
        </View>
      ))}
      {ROWS.map(({ title, height }) => (
        <View key={height} style={[styles.layer, { backgroundColor: colors.surface }]}>
          <AppText variant="headline">{title}</AppText>
          <SkeletonRows count={3} rowHeight={height} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing['space-12'],
  },
  layer: {
    gap: spacing['space-8'],
    padding: spacing['space-16'],
    borderRadius: radius['r-control'],
  },
});

const section: DemoSection = { id: 'skeleton', title: 'Skeleton', Component: SkeletonDemo };
export default section;
