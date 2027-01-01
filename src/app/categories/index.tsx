import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { getCategories, type Category, type TransactionType } from '@/api/categories';
import { queryKeys } from '@/api/keys';
import { useRefreshByUser, useRefreshOnFocus } from '@/api/refresh';
import { useRetry } from '@/api/useRetry';
import { AppText } from '@/components/ui/AppText';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListRow } from '@/components/ui/ListRow';
import { LoadError } from '@/components/ui/LoadError';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { categoryColor } from '@/theme/category-color';
import { palettes } from '@/theme/colors';
import { spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

const KEYS = [queryKeys.categories];
const TYPES = [
  { value: 'expense', label: 'Расходы' },
  { value: 'income', label: 'Доходы' },
] as const;
const SKELETONS = { count: 6, rowHeight: 56 };

export default function CategoriesScreen() {
  const [type, setType] = useState<TransactionType>('expense');
  const { data, isError, refetch } = useQuery({
    queryKey: queryKeys.categories,
    queryFn: ({ signal }) => getCategories(signal),
  });
  useRefreshOnFocus(KEYS);
  const { refreshing, onRefresh } = useRefreshByUser(KEYS);
  const { retrying, retry } = useRetry(refetch);
  const failed = isError || retrying;

  return (
    <Screen scroll refreshing={refreshing} onRefresh={onRefresh}>
      <ScreenHeader
        title="Категории"
        rightIcon="plus"
        rightLabel="Добавить"
        onRightPress={() => router.navigate(`/categories/new?type=${type}`)}
      />
      <View style={styles.content}>
        <SegmentedControl options={TYPES} value={type} onChange={setType} />
        {data ? (
          <>
            {failed ? <LoadError variant="inline" retrying={retrying} onRetry={retry} /> : null}
            <List categories={data.filter((category) => category.type === type)} />
          </>
        ) : failed ? (
          <LoadError variant="screen" retrying={retrying} onRetry={retry} />
        ) : (
          <SkeletonRows {...SKELETONS} />
        )}
      </View>
    </Screen>
  );
}

function List({ categories }: { categories: readonly Category[] }) {
  const { scheme } = useTheme();
  if (categories.length === 0) {
    return (
      <EmptyState
        icon="tag"
        title="Категорий пока нет"
        actionLabel="Готовый набор"
        onAction={() => router.navigate('/categories/presets')}
      />
    );
  }
  return (
    <>
      <View>
        {categories.map(({ id, name, icon, color }) => (
          <ListRow
            key={id}
            icon={icon}
            iconColor={categoryColor(color ?? palettes.light['cat-other'], scheme)}
            title={name}
            trailing="chevron"
            onPress={() => router.navigate(`/categories/${id}`)}
          />
        ))}
      </View>
      <AppText variant="caption" color="ink-3">
        Категории общие для вас двоих.
      </AppText>
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    gap: spacing['space-12'],
    paddingTop: spacing['space-8'],
    paddingBottom: spacing['space-20'],
    paddingHorizontal: spacing['space-20'],
  },
});
