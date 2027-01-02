import { useQuery } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';

import { getCategories } from '@/api/categories';
import { queryKeys } from '@/api/keys';
import { useRetry } from '@/api/useRetry';
import { PresetsForm } from '@/components/category/PresetsForm';
import { LoadError } from '@/components/ui/LoadError';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { spacing } from '@/theme/layout';

const TITLE = 'Категории';
const SKELETONS = { count: 6, rowHeight: 60 };

export default function CategoryPresetsScreen() {
  const { data, isError, refetch } = useQuery({
    queryKey: queryKeys.categories,
    queryFn: ({ signal }) => getCategories(signal),
  });
  const { retrying, retry } = useRetry(refetch);
  if (data) return <PresetsForm title={TITLE} categories={data} />;

  return (
    <Screen>
      <ScreenHeader left="close" title={TITLE} />
      {isError || retrying ? (
        <LoadError variant="screen" retrying={retrying} onRetry={retry} />
      ) : (
        <View style={styles.loading}>
          <SkeletonRows {...SKELETONS} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: {
    paddingTop: spacing['space-8'],
    paddingHorizontal: spacing['space-20'],
  },
});
