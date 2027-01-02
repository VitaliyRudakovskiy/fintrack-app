import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { getCategories, type Category, type CategoryInput } from '@/api/categories';
import { ApiError } from '@/api/client';
import { invalidateAfter } from '@/api/invalidate';
import { queryKeys } from '@/api/keys';
import { useRetry } from '@/api/useRetry';
import { CategoryForm } from '@/components/category/CategoryForm';
import { DeleteCategory } from '@/components/category/DeleteCategory';
import { saveCategory } from '@/components/category/saveCategory';
import { useDeleteCategory } from '@/components/category/useDeleteCategory';
import { useLeaveWhen } from '@/components/form/useLeaveWhen';
import { LoadError } from '@/components/ui/LoadError';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { useSnackbar } from '@/components/ui/Snackbar';
import { goBackOrHome } from '@/lib/navigation';
import { radius, spacing } from '@/theme/layout';

const TITLE = 'Изменить категорию';
/** Тип, название, значки и цвета. */
const BLOCKS = [48, 54, 160, 48];

export default function EditCategoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { show } = useSnackbar();
  const { data, isError, isFetching, isFetchedAfterMount, refetch } = useQuery({
    queryKey: queryKeys.categories,
    queryFn: ({ signal }) => getCategories(signal),
    refetchOnMount: 'always',
  });
  const { retrying, retry } = useRetry(refetch);
  const settled = data !== undefined && isFetchedAfterMount && !isFetching;
  const current = data?.find((category) => String(category.id) === id);

  /** Заполняет форму один раз: второй человек мог изменить категорию, но начатый ввод важнее. */
  const [initial, setInitial] = useState<Category | null>(null);
  if (!initial && settled && current) setInitial(current);

  const [removed, setRemoved] = useState(false);
  // По списку из кэша не судим: в нём может ещё не быть новой категории.
  const missing = removed || (settled && !isError && !current);

  const deletion = useDeleteCategory(initial);

  const leaveMissing = () => {
    show({ message: 'Категория удалена', tone: 'error' });
    router.dismissTo('/categories');
  };
  useLeaveWhen(missing && !initial, leaveMissing);

  if (!initial) {
    return (
      <Screen>
        <ScreenHeader left="close" title={TITLE} />
        {!missing && (isError || retrying) ? (
          <LoadError variant="screen" retrying={retrying} onRetry={retry} />
        ) : (
          <View style={styles.loading}>
            {BLOCKS.map((height, index) => (
              <Skeleton key={index} height={height} radius={radius['r-control']} />
            ))}
          </View>
        )}
      </Screen>
    );
  }

  const save = async (input: CategoryInput) => {
    try {
      return await saveCategory(queryClient, initial, input);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        setRemoved(true);
        void invalidateAfter('category', queryClient);
      }
      throw error;
    }
  };

  const close = (category: Category) => {
    queryClient.setQueryData<Category[]>(queryKeys.categories, (list) =>
      list?.map((other) => (other.id === category.id ? category : other)),
    );
    // Не ждать: ответы могут идти до двух минут.
    void invalidateAfter('category', queryClient);
    goBackOrHome();
  };

  return (
    <CategoryForm
      title={TITLE}
      submitLabel="Сохранить"
      initial={initial}
      failedText="Не удалось сохранить. Попробуйте ещё раз"
      unknownText="Нет ответа. Проверьте список категорий, прежде чем повторять"
      typeLocked={deletion.inUse}
      afterFields={(busy) => <DeleteCategory deletion={deletion} disabled={busy} />}
      // Пока открыто окно удаления, оно и ответит, что с категорией.
      gone={deletion.deleted || (missing && !deletion.asking)}
      onGone={deletion.deleted ? goBackOrHome : leaveMissing}
      onSubmit={save}
      onSaved={close}
    />
  );
}

const styles = StyleSheet.create({
  loading: {
    gap: spacing['space-16'],
    paddingTop: spacing['space-8'],
    paddingHorizontal: spacing['space-20'],
  },
});
