import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { ListRow } from '@/components/ui/ListRow';
import { LoadError } from '@/components/ui/LoadError';
import { radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import type { DemoSection } from './types';

const RETRY_MS = 1500;
const HEIGHT = 240;

function LoadErrorDemo() {
  const { colors } = useTheme();
  const [retrying, setRetrying] = useState(false);
  const [calls, setCalls] = useState(0);

  const retry = () => {
    setCalls((count) => count + 1);
    setRetrying(true);
    setTimeout(() => setRetrying(false), RETRY_MS);
  };

  return (
    <View style={styles.list}>
      <AppText variant="body">{`Повторов: ${calls}`}</AppText>
      <View style={[styles.panel, styles.screen, { backgroundColor: colors.surface }]}>
        <LoadError variant="screen" retrying={retrying} onRetry={retry} />
      </View>
      <View style={[styles.panel, styles.rows, { backgroundColor: colors.surface }]}>
        <LoadError variant="inline" retrying={retrying} onRetry={retry} />
        <View>
          <ListRow icon="shopping-cart" iconColor="cat-food" title="Продукты" value="42,70" />
          <ListRow icon="coffee" iconColor="cat-cafe" title="Кафе" value="18,00" />
          <ListRow icon="taxi" iconColor="cat-move" title="Транспорт" value="9,40" />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing['space-12'],
  },
  panel: {
    borderRadius: radius['r-control'],
  },
  screen: {
    minHeight: HEIGHT,
  },
  rows: {
    gap: spacing['space-8'],
    padding: spacing['space-12'],
  },
});

const section: DemoSection = { id: 'load-error', title: 'LoadError', Component: LoadErrorDemo };
export default section;
