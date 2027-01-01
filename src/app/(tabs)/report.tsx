import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { TransactionType } from '@/api/categories';
import { queryKeys } from '@/api/keys';
import { useRefreshByUser, useRefreshOnFocus } from '@/api/refresh';
import { getSummary, type Summary } from '@/api/reports';
import { useSlowFirstLoad } from '@/api/slowRequests';
import { useRetry } from '@/api/useRetry';
import { TabScreen } from '@/components/navigation/TabScreen';
import { TabTitle } from '@/components/navigation/TabTitle';
import { PeriodChip } from '@/components/period/PeriodChip';
import { CategoryBreakdown } from '@/components/report/CategoryBreakdown';
import { BAR_GAP, BAR_HEIGHT, SummaryBars } from '@/components/report/SummaryBars';
import { AmountText } from '@/components/ui/AmountText';
import { AppText } from '@/components/ui/AppText';
import { LoadError } from '@/components/ui/LoadError';
import { Skeleton } from '@/components/ui/Skeleton';
import { useOperationFilters } from '@/lib/operationFilters';
import { usePeriod } from '@/lib/period';
import { radius, spacing } from '@/theme/layout';

const KEYS = [queryKeys.summary.all, queryKeys.categories];
const HERO = { width: 220, height: 62 };
/** При шрифте 200% сумма меньше, но целиком. */
const HERO_MIN = 24;

export default function ReportScreen() {
  const { from, to } = usePeriod();
  const [type, setType] = useState<TransactionType>('expense');
  const { data, isError, refetch } = useQuery({
    queryKey: queryKeys.summary.range(from, to),
    queryFn: ({ signal }) => getSummary(from, to, signal),
  });
  useRefreshOnFocus(KEYS);
  const { refreshing, onRefresh } = useRefreshByUser(KEYS);
  const waking = useSlowFirstLoad([queryKeys.summary.range(from, to), queryKeys.categories]);
  const { retrying, retry } = useRetry(refetch);
  const failed = isError || retrying;

  const queryClient = useQueryClient();
  const { setFilters } = useOperationFilters();
  const leaving = useRef(false);
  useFocusEffect(
    useCallback(() => {
      leaving.current = false;
    }, []),
  );
  const openOperations = (categoryId: number) => {
    if (leaving.current) return;
    leaving.current = true;
    setFilters({ type, categoryId, authorId: null });
    // Сумма в отчёте свежая: список из кэша мог бы с ней разойтись.
    void queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all });
    router.navigate('/operations');
  };

  return (
    <TabScreen scroll refreshing={refreshing} onRefresh={onRefresh} waking={waking}>
      <TabTitle right={<PeriodChip />}>Отчёт</TabTitle>
      {!data && failed ? (
        <LoadError variant="screen" retrying={retrying} onRetry={retry} />
      ) : (
        <>
          <View style={styles.content}>
            {failed ? <LoadError variant="inline" retrying={retrying} onRetry={retry} /> : null}
            <Total summary={data} />
          </View>
          <CategoryBreakdown
            totals={data?.by_category}
            type={type}
            onTypeChange={setType}
            onOpen={openOperations}
          />
        </>
      )}
    </TabScreen>
  );
}

function Total({ summary }: { summary?: Summary }) {
  return (
    <View style={styles.total}>
      <AppText variant="label" color="ink-2">
        Доходы минус расходы, вместе
      </AppText>
      {summary ? (
        <>
          <AmountText variant="amountHero" minFontSize={HERO_MIN} cents={summary.balance_cents} />
          <SummaryBars incomeCents={summary.income_cents} expenseCents={summary.expense_cents} />
        </>
      ) : (
        <>
          <Skeleton {...HERO} />
          <View style={styles.bars}>
            <Skeleton height={BAR_HEIGHT} radius={radius['r-control']} />
            <Skeleton height={BAR_HEIGHT} radius={radius['r-control']} />
          </View>
        </>
      )}
      <View style={styles.note}>
        <AppText variant="caption" color="ink-3">
          Траты из копилки учтены, пополнения и закрытые цели нет.
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing['space-8'],
    paddingTop: spacing['space-8'],
    paddingHorizontal: spacing['space-20'],
    paddingBottom: spacing['space-16'],
  },
  total: {
    gap: 4,
  },
  bars: {
    gap: BAR_GAP,
  },
  note: {
    paddingTop: 4,
  },
});
