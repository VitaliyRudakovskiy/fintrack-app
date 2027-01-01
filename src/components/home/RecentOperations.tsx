import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { getCategories } from '@/api/categories';
import { queryKeys } from '@/api/keys';
import { getProfiles } from '@/api/profiles';
import { getTransactions } from '@/api/transactions';
import { useRetry } from '@/api/useRetry';
import { AppText } from '@/components/ui/AppText';
import { LoadError } from '@/components/ui/LoadError';
import { MoneyLayer } from '@/components/ui/MoneyLayer';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { TransactionRow } from '@/components/ui/TransactionRow';
import { useToday } from '@/lib/useToday';
import { opacity, spacing, touchTarget } from '@/theme/layout';

import { recentSubtitle } from './recentSubtitle';

export const RECENT = { limit: 5 } as const;
const ROW_HEIGHT = 64;

export function RecentOperations() {
  const today = useToday();
  const queryClient = useQueryClient();
  const operations = useQuery({
    queryKey: queryKeys.transactions.list(RECENT),
    queryFn: ({ signal }) => getTransactions(RECENT, signal),
  });
  const categories = useQuery({
    queryKey: queryKeys.categories,
    queryFn: ({ signal }) => getCategories(signal),
  });
  const { data: profiles } = useQuery({
    queryKey: queryKeys.profiles,
    queryFn: ({ signal }) => getProfiles(signal),
  });
  const { retrying, retry } = useRetry(() =>
    Promise.all([operations, categories].map(({ isError, refetch }) => isError && refetch())),
  );

  const items = operations.data;
  const known = categories.data;
  const failed = retrying || operations.isError || categories.isError;

  // Партнёр мог добавить категорию уже после загрузки списка. Номера те же: второй раз не спрашивать.
  const unknown =
    items && known
      ? items
          .map(({ category_id }) => category_id)
          .filter((id) => !known.some((category) => category.id === id))
          .join()
      : '';
  const asked = useRef('');
  useEffect(() => {
    if (!unknown || unknown === asked.current) return;
    asked.current = unknown;
    void queryClient.invalidateQueries({ queryKey: queryKeys.categories });
  }, [unknown, queryClient]);

  return (
    <MoneyLayer tone="surface">
      <View style={styles.content}>
        <View style={styles.header}>
          <View style={styles.title}>
            <AppText variant="headline" accessibilityRole="header">
              Последние операции
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            aria-label="Все операции"
            onPress={() => router.navigate('/operations')}
            style={({ pressed }) => [styles.all, pressed && styles.pressed]}
          >
            <AppText variant="labelStrong" color="primary">
              Все
            </AppText>
          </Pressable>
        </View>
        {failed ? <LoadError variant="inline" retrying={retrying} onRetry={retry} /> : null}
        {items && known ? (
          items.length > 0 ? (
            items.map((operation) => {
              const category = known.find(({ id }) => id === operation.category_id);
              const author = profiles?.find(({ id }) => id === operation.author_id);
              return (
                <TransactionRow
                  key={operation.id}
                  categoryName={category?.name ?? 'Категория'}
                  icon={category?.icon ?? null}
                  color={category?.color ?? null}
                  subtitle={recentSubtitle(operation, today)}
                  amountCents={operation.amount_cents}
                  type={operation.type}
                  authorName={author?.name ?? ''}
                  authorColor={author?.color ?? ''}
                />
              );
            })
          ) : (
            <View style={styles.empty}>
              <AppText variant="bodyText" color="ink-2" align="center">
                Здесь появятся расходы и доходы
              </AppText>
            </View>
          )
        ) : failed ? null : (
          <SkeletonRows count={RECENT.limit} rowHeight={ROW_HEIGHT} />
        )}
      </View>
    </MoneyLayer>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: spacing['space-16'],
    paddingHorizontal: spacing['space-20'],
    paddingBottom: spacing['space-16'],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-12'],
    minHeight: touchTarget,
  },
  title: {
    flex: 1,
    minWidth: 0,
  },
  all: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    minWidth: touchTarget,
    minHeight: touchTarget,
  },
  pressed: {
    opacity: opacity.pressed,
  },
  empty: {
    paddingVertical: spacing['space-24'],
  },
});
