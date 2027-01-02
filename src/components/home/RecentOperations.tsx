import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { getCategories } from '@/api/categories';
import { queryKeys } from '@/api/keys';
import { getProfiles } from '@/api/profiles';
import { getTransactions, type Transaction } from '@/api/transactions';
import { useMe } from '@/api/useMe';
import { useRetry } from '@/api/useRetry';
import { OperationRow } from '@/components/operation/OperationRow';
import { OperationSheet } from '@/components/operation/OperationSheet';
import { AppText } from '@/components/ui/AppText';
import { LoadError } from '@/components/ui/LoadError';
import { MoneyLayer } from '@/components/ui/MoneyLayer';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { useToday } from '@/lib/useToday';
import { opacity, spacing, touchTarget } from '@/theme/layout';

import { FirstSteps } from './FirstSteps';
import { stepsLeft } from './stepsLeft';
import { recentSubtitle } from './recentSubtitle';

export const RECENT = { limit: 5 } as const;
const ROW_HEIGHT = 64;

export function RecentOperations() {
  const today = useToday();
  const [opened, setOpened] = useState<Transaction | null>(null);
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
  const { data: me, isError: meFailed } = useMe();
  const mine = { author_id: me?.id, limit: 1 };
  const own = useQuery({
    queryKey: queryKeys.transactions.list(mine),
    queryFn: ({ signal }) => getTransactions(mine, signal),
    enabled: me?.balance_cents === 0,
  });
  const { retrying, retry } = useRetry(() =>
    Promise.all([operations, categories, own].map(({ isError, refetch }) => isError && refetch())),
  );

  const items = operations.data;
  const known = categories.data;
  const failed = retrying || operations.isError || categories.isError || own.isError;
  const steps = stepsLeft({
    balanceCents: me?.balance_cents,
    own: own.data,
    categories: known,
  });
  // Ошибку профиля показывает слой баланса, операции её не ждут. Непустой список ждать не заставляет.
  const deciding = steps === null && !failed && !meFailed;
  const starting = items && steps !== null && steps.length > 0;
  const onlySteps = starting && items.length === 0;

  // Партнёр мог добавить категорию уже после загрузки списка. Пока номера те же, второй раз не спрашивать.
  const unknown =
    items && known
      ? items
          .map(({ category_id }) => category_id)
          .filter((id) => !known.some((category) => category.id === id))
          .join()
      : '';
  useEffect(() => {
    if (unknown) void queryClient.invalidateQueries({ queryKey: queryKeys.categories });
  }, [unknown, queryClient]);

  return (
    <MoneyLayer tone="surface">
      <View style={styles.content}>
        {starting ? <FirstSteps steps={steps} /> : null}
        {onlySteps ? null : (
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
        )}
        {failed ? <LoadError variant="inline" retrying={retrying} onRetry={retry} /> : null}
        {onlySteps ? null : items && known && !(deciding && items.length === 0) ? (
          items.length > 0 ? (
            items.map((operation) => (
              <OperationRow
                key={operation.id}
                operation={operation}
                category={known.find(({ id }) => id === operation.category_id)}
                author={profiles?.find(({ id }) => id === operation.author_id)}
                subtitle={recentSubtitle(operation, today)}
                onOpen={setOpened}
              />
            ))
          ) : steps === null ? null : (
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
      <OperationSheet operation={opened} onClose={() => setOpened(null)} />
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
