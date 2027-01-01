import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Deposit } from '@/api/deposits';
import { queryKeys } from '@/api/keys';
import { getProfiles } from '@/api/profiles';
import { useMe } from '@/api/useMe';
import { useRetry } from '@/api/useRetry';
import { DepositItem } from '@/components/deposit/DepositItem';
import { AppText } from '@/components/ui/AppText';
import { LoadError } from '@/components/ui/LoadError';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { useToday } from '@/lib/useToday';
import { opacity, spacing, touchTarget } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

export const RECENT = { limit: 2 } as const;
const ROW_HEIGHT = 60;
const LINE_GAP = 10;

type RecentDepositsProps = {
  goalId: number;
  deposits: UseQueryResult<Deposit[]>;
};

/** Последние пополнения цели и вход в историю. Без пополнений ничего не рисует. */
export function RecentDeposits({ goalId, deposits }: RecentDepositsProps) {
  const { colors } = useTheme();
  const today = useToday();
  const me = useMe();
  const profiles = useQuery({
    queryKey: queryKeys.profiles,
    queryFn: ({ signal }) => getProfiles(signal),
  });
  const queries = [deposits, me, profiles];
  const { retrying, retry } = useRetry(() =>
    Promise.all(queries.map(({ isError, refetch }) => isError && refetch())),
  );
  const failed = retrying || queries.some(({ isError }) => isError);

  const items = deposits.data;
  if (items?.length === 0 && !failed) return null;

  const open = () => router.navigate(`/goals/${goalId}/deposits`);

  return (
    <View>
      <View style={styles.header}>
        <View style={styles.title}>
          <AppText variant="headline" accessibilityRole="header">
            Пополнения
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          aria-label="Все пополнения"
          onPress={open}
          style={({ pressed }) => [styles.all, pressed && styles.pressed]}
        >
          <AppText variant="labelStrong" color="primary">
            Все
          </AppText>
        </Pressable>
      </View>
      {failed ? <LoadError variant="inline" retrying={retrying} onRetry={retry} /> : null}
      {items && me.data && profiles.data ? (
        items.map((deposit) => (
          <DepositItem
            key={deposit.id}
            deposit={deposit}
            me={me.data}
            profiles={profiles.data}
            today={today}
            onPress={open}
          />
        ))
      ) : failed ? null : (
        <SkeletonRows count={RECENT.limit} rowHeight={ROW_HEIGHT} />
      )}
      <View style={[styles.line, { backgroundColor: colors.line }]} />
    </View>
  );
}

const styles = StyleSheet.create({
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
  line: {
    height: 1,
    marginVertical: LINE_GAP,
  },
});
