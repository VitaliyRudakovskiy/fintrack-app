import type { ComponentProps } from 'react';
import { RefreshControl, ScrollView } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

type RefreshScrollViewProps = Omit<ComponentProps<typeof ScrollView>, 'refreshControl'> & {
  refreshing?: boolean;
  /** Без него жеста обновления нет. */
  onRefresh?: () => void;
};

/** Прокрутка с жестом обновления. Для списков: FlatList.renderScrollComponent. */
export function RefreshScrollView({
  refreshing = false,
  onRefresh,
  ...rest
}: RefreshScrollViewProps) {
  const { colors } = useTheme();

  return (
    <ScrollView
      {...rest}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
            progressBackgroundColor={colors.surface}
          />
        ) : undefined
      }
    />
  );
}
