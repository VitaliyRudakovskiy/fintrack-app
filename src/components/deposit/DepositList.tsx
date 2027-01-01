import { useQuery, type QueryKey, type UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { queryKeys } from '@/api/keys';
import type { Deposit } from '@/api/deposits';
import { getProfiles } from '@/api/profiles';
import { useRefreshByUser, useRefreshOnFocus } from '@/api/refresh';
import { useMe } from '@/api/useMe';
import { useRetry } from '@/api/useRetry';
import { AppText } from '@/components/ui/AppText';
import { LoadError } from '@/components/ui/LoadError';
import { RefreshScrollView } from '@/components/ui/RefreshScrollView';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { useToday } from '@/lib/useToday';
import { spacing } from '@/theme/layout';

import { DepositItem } from './DepositItem';
import type { useDepositPages } from './useDepositPages';

const ROW_HEIGHT = 64;
const SKELETONS = 5;

type DepositListProps = {
  list: ReturnType<typeof useDepositPages>;
  /** Слой над списком, прокручивается вместе с ним. */
  header: ReactNode;
  /** Чьи это пополнения: без этих данных список не показать. */
  owner?: Pick<UseQueryResult, 'data' | 'isError' | 'refetch'>;
  /** Экран уже закрывается сам, сообщать об ошибке незачем. */
  hideError?: boolean;
  /** Нажатие на пополнение; без него строки не нажимаются. */
  onPress?: (deposit: Deposit) => void;
  /** Данные экрана, которые нужно обновлять вместе с профилями. */
  refreshed: readonly QueryKey[];
};

/** История пополнений с подгрузкой. */
export function DepositList({
  list,
  header,
  owner,
  hideError = false,
  onPress,
  refreshed,
}: DepositListProps) {
  const today = useToday();
  const me = useMe();
  const profiles = useQuery({
    queryKey: queryKeys.profiles,
    queryFn: ({ signal }) => getProfiles(signal),
  });
  const keys = [...refreshed, queryKeys.profiles, queryKeys.me];
  useRefreshOnFocus(keys);
  const { refreshing, onRefresh } = useRefreshByUser(keys);

  const needed = owner ? [owner, me, profiles] : [me, profiles];
  const main = useRetry(() =>
    Promise.all([
      list.items && !list.refreshFailed ? null : list.refetch(),
      ...needed.map(({ isError, refetch }) => (isError ? refetch() : null)),
    ]),
  );
  const more = useRetry(list.loadMore);

  const { items, hasMore } = list;
  const ready =
    items && me.data && profiles.data && (!owner || owner.data !== undefined)
      ? { items, me: me.data, profiles: profiles.data }
      : null;
  const failed =
    !hideError &&
    (main.retrying || list.isError || list.refreshFailed || needed.some(({ isError }) => isError));

  return (
    <FlatList
      style={styles.list}
      contentContainerStyle={styles.content}
      data={ready?.items ?? []}
      keyExtractor={({ id }) => String(id)}
      renderItem={({ item }) =>
        ready ? (
          <View style={styles.row}>
            <DepositItem
              deposit={item}
              me={ready.me}
              profiles={ready.profiles}
              today={today}
              onPress={onPress && (() => onPress(item))}
            />
          </View>
        ) : null
      }
      initialNumToRender={12}
      windowSize={11}
      // Пустой список сообщает о конце ещё до загрузки, и вторая страница запросилась бы сразу.
      onEndReached={ready ? list.onEndReached : undefined}
      onEndReachedThreshold={1}
      renderScrollComponent={(props) => (
        <RefreshScrollView {...props} refreshing={refreshing} onRefresh={onRefresh} />
      )}
      ListHeaderComponent={
        <View style={styles.header}>
          {header}
          {ready && failed ? (
            <View style={styles.error}>
              <LoadError variant="inline" retrying={main.retrying} onRetry={main.retry} />
            </View>
          ) : null}
        </View>
      }
      ListEmptyComponent={
        ready ? (
          <View style={styles.empty}>
            <AppText variant="bodyText" color="ink-2" align="center">
              Пополнений пока нет
            </AppText>
          </View>
        ) : failed ? (
          <LoadError variant="screen" retrying={main.retrying} onRetry={main.retry} />
        ) : (
          <View style={styles.side}>
            <SkeletonRows count={SKELETONS} rowHeight={ROW_HEIGHT} />
          </View>
        )
      }
      ListFooterComponent={
        !ready ? undefined : !hasMore ? (
          onPress && ready.items.length > 0 ? (
            <View style={styles.side}>
              <AppText variant="caption" color="ink-3">
                Нажмите на пополнение, чтобы отменить его.
              </AppText>
            </View>
          ) : undefined
        ) : (
          <View style={styles.side}>
            {list.moreFailed || more.retrying ? (
              <LoadError variant="inline" retrying={more.retrying} onRetry={more.retry} />
            ) : (
              <SkeletonRows count={1} rowHeight={ROW_HEIGHT} />
            )}
          </View>
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingBottom: spacing['space-20'],
  },
  header: {
    marginBottom: spacing['space-12'],
  },
  error: {
    paddingTop: spacing['space-12'],
    paddingHorizontal: spacing['space-20'],
  },
  row: {
    justifyContent: 'center',
    minHeight: ROW_HEIGHT,
    paddingHorizontal: spacing['space-20'],
  },
  side: {
    paddingHorizontal: spacing['space-20'],
  },
  empty: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing['space-32'],
  },
});
