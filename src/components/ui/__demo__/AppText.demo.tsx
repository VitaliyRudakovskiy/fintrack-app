import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { spacing } from '@/theme/layout';
import { textVariants } from '@/theme/typography';

import type { DemoSection } from './types';

function AppTextDemo() {
  return (
    <View testID="fintrack-demo-apptext" style={styles.list}>
      {textVariants.map((variant) => (
        <View key={variant} style={styles.item}>
          <AppText variant="caption" color="ink-3">
            {variant}
          </AppText>
          <AppText variant={variant}>{'Пример текста 1\u00A0284,50'}</AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing['space-20'],
  },
  item: {
    gap: spacing['space-4'],
  },
});

const section: DemoSection = { id: 'app-text', title: 'AppText', Component: AppTextDemo };
export default section;
