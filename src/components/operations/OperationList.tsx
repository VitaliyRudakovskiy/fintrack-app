import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, View, type ListRenderItemInfo } from 'react-native';

import { getCategories, type Category } from '@/api/categories';
import { queryKeys } from '@/api/keys';
import { getProfiles, type ProfileSummary } from '@/api/profiles';
import { useRefreshByUser, useRefreshOnFocus } from '@/api/refresh';
import type { Transaction } from '@/api/transactions';
import { useRetry } from '@/api/useRetry';
import { OperationRow } from '@/components/operation/OperationRow';
import { OperationSheet } from '@/components/operation/OperationSheet';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadError } from '@/components/ui/LoadError';
import { RefreshScrollView } from '@/components/ui/RefreshScrollView';
import { Skeleton, SkeletonRows } from '@/components/ui/Skeleton';
import { formatDay, monthOf, monthRange, type ISODate, type Period } from '@/lib/dates';
import { useOperationFilters, type filterQuery } from '@/lib/operationFilters';
import { groupByDay, operationSubtitle, type DaySection } from '@/lib/operations';
import { useToday } from '@/lib/useToday';
import { spacing } from '@/theme/layout';

import { DayHeader } from './DayHeader';
import { useTransactionPages } from './useTransactionPages';

const ROW_HEIGHT = 64;
const SKELETONS = 6;
const NOT_FOUND = 'За эти даты ничего не нашлось';
const REFRESHED = [queryKeys.transactions.all, queryKeys.categories, queryKeys.profiles];

type DayItem = Pick<DaySection, 'date' | 'totalCents'> & { key: string; first: boolean };
type RowItem = { key: string; operation: Transaction };
type Item = DayItem | RowItem;

const byId = <T extends { id: number }>(items: readonly T[] = []): ReadonlyMap<number, T> =>
  new Map(items.map((item) => [item.id, item]));

function toItems(days: readonly DaySection[]): Item[] {
  return days.flatMap(({ date, totalCents, items }, index): Item[] => [
    { key: date, date, totalCents, first: index === 0 },
    ...items.map((operation) => ({ key: String(operation.id), operation })),
  ]);
}

function renderItem(
  item: Item,
  today: ISODate,
  categories: ReadonlyMap<number, Category>,
  profiles: ReadonlyMap<number, ProfileSummary>,
  onOpen: (operation: Transaction) => void,
) {
  if ('date' in item) {
    const { date, totalCents, first } = item;
    const label = formatDay(date, today, { capitalize: true });
    return <DayHeader label={label} totalCents={totalCents} first={first} />;
  }
  const { operation } = item;
  return (
    <OperationRow
      operation={operation}
      category={categories.get(operation.category_id)}
      author={profiles.get(operation.author_id)}
      subtitle={operationSubtitle(operation.note, operation.source)}
      onOpen={onOpen}
    />
  );
}

type OperationListProps = Period & { filters: ReturnType<typeof filterQuery> };

export function OperationList({ from, to, filters }: OperationListProps) {
  const today = useToday();
  const [opened, setOpened] = useState<Transaction | null>(null);
  const list = useTransactionPages({ from, to, ...filters });
  const filtered = Object.keys(filters).length > 0;
  const { reset } = useOperationFilters();
  const { year, month } = monthOf(today);
  const current = monthRange(year, month);
  const isCurrentMonth = from === current.from && to === current.to;
  const categories = useQuery({
    queryKey: queryKeys.categories,
    queryFn: ({ signal }) => getCategories(signal),
  });
  const profiles = useQuery({
    queryKey: queryKeys.profiles,
    queryFn: ({ signal }) => getProfiles(signal),
  });
  useRefreshOnFocus(REFRESHED);
  const { refreshing, onRefresh } = useRefreshByUser(REFRESHED);
  const main = useRetry(() =>
    Promise.all([
      list.items && !list.refreshFailed ? null : list.refetch(),
      categories.isError ? categories.refetch() : null,
    ]),
  );
  const more = useRetry(list.loadMore);

  const { items, hasMore } = list;
  const rows = useMemo(() => toItems(groupByDay(items ?? [], hasMore)), [items, hasMore]);
  const categoryById = useMemo(() => byId(categories.data), [categories.data]);
  const profileById = useMemo(() => byId(profiles.data), [profiles.data]);

  const ready = items !== undefined && categories.data !== undefined;
  const failed = main.retrying || list.isError || list.refreshFailed || categories.isError;

  return (
    <>
      {ready && failed ? (
        <View style={styles.error}>
          <LoadError variant="inline" retrying={main.retrying} onRetry={main.retry} />
        </View>
      ) : null}
      <FlatList
        style={styles.list}
        contentContainerStyle={styles.content}
        data={ready ? rows : []}
        renderItem={({ item }: ListRenderItemInfo<Item>) =>
          renderItem(item, today, categoryById, profileById, setOpened)
        }
        initialNumToRender={12}
        windowSize={11}
        // Пустой список сообщает о конце ещё до загрузки, и вторая страница запросилась бы сразу.
        onEndReached={ready ? list.onEndReached : undefined}
        onEndReachedThreshold={1}
        renderScrollComponent={(props) => (
          <RefreshScrollView {...props} refreshing={refreshing} onRefresh={onRefresh} />
        )}
        ListEmptyComponent={
          ready && failed ? undefined : ready && filtered ? (
            <EmptyState
              icon="magnifying-glass"
              title={NOT_FOUND}
              message="Уберите часть фильтров или выберите другой период."
              actionLabel="Сбросить фильтры"
              onAction={reset}
            />
          ) : ready && !isCurrentMonth ? (
            <EmptyState
              icon="magnifying-glass"
              title={NOT_FOUND}
              message="Выберите другой период."
            />
          ) : ready ? (
            <EmptyState
              icon="list-bullets"
              title="Здесь появятся расходы и доходы"
              actionLabel="Записать"
              onAction={() => router.navigate('/operation/new')}
            />
          ) : failed ? (
            <LoadError variant="screen" retrying={main.retrying} onRetry={main.retry} />
          ) : (
            <SkeletonRows count={SKELETONS} rowHeight={ROW_HEIGHT} />
          )
        }
        ListFooterComponent={
          !ready || !hasMore ? undefined : list.moreFailed || more.retrying ? (
            <View style={styles.more}>
              <LoadError variant="inline" retrying={more.retrying} onRetry={more.retry} />
            </View>
          ) : (
            <View style={styles.more}>
              <Skeleton height={ROW_HEIGHT - spacing['space-16']} />
            </View>
          )
        }
      />
      <OperationSheet operation={opened} onClose={() => setOpened(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  error: {
    paddingHorizontal: spacing['space-20'],
    paddingBottom: spacing['space-8'],
  },
  list: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing['space-20'],
    paddingBottom: spacing['space-20'],
  },
  more: {
    paddingVertical: spacing['space-8'],
  },
});
