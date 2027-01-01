import { useQuery } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';

import { getCategories, type TransactionType } from '@/api/categories';
import { queryKeys } from '@/api/keys';
import type { CategoryTotal } from '@/api/reports';
import { useRetry } from '@/api/useRetry';
import { AppText } from '@/components/ui/AppText';
import { LoadError } from '@/components/ui/LoadError';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { CategoryBar, ROW_HEIGHT } from './CategoryBar';
import { percentLabels } from './percents';

const TYPES = [
  { value: 'expense', label: 'Расходы' },
  { value: 'income', label: 'Доходы' },
] as const;
const EMPTY = {
  expense: 'За этот период расходов нет',
  income: 'За этот период доходов нет',
} as const satisfies Record<TransactionType, string>;

type CategoryBreakdownProps = {
  /** undefined: отчёт ещё загружается. */
  totals: readonly CategoryTotal[] | undefined;
  type: TransactionType;
  onTypeChange: (type: TransactionType) => void;
  onOpen: (categoryId: number) => void;
};

/** Суммы по категориям, самые большие сверху. */
export function CategoryBreakdown({ totals, type, onTypeChange, onOpen }: CategoryBreakdownProps) {
  const { colors } = useTheme();
  const {
    data: categories,
    isError,
    refetch,
  } = useQuery({
    queryKey: queryKeys.categories,
    queryFn: ({ signal }) => getCategories(signal),
  });
  const { retrying, retry } = useRetry(refetch);
  const failed = !categories && (isError || retrying);

  const rows = totals
    ?.filter((total) => total.type === type)
    .sort((left, right) => right.amount_cents - left.amount_cents);
  const percents = percentLabels((rows ?? []).map(({ amount_cents }) => amount_cents));

  return (
    <View style={[styles.panel, { backgroundColor: colors.bg }]}>
      <SegmentedControl options={TYPES} value={type} onChange={onTypeChange} />
      {failed ? <LoadError variant="inline" retrying={retrying} onRetry={retry} /> : null}
      {!rows || (!categories && !failed) ? (
        <SkeletonRows count={5} rowHeight={ROW_HEIGHT} />
      ) : rows.length === 0 ? (
        <View style={styles.empty}>
          <AppText variant="bodyText" color="ink-2" align="center">
            {EMPTY[type]}
          </AppText>
        </View>
      ) : (
        <View>
          {rows.map(({ category_id: id, name, amount_cents }, index) => {
            const category = categories?.find((item) => item.id === id);
            return (
              <CategoryBar
                key={id}
                name={name}
                icon={category?.icon ?? null}
                color={category?.color ?? null}
                percentLabel={percents[index]}
                amountCents={amount_cents}
                share={amount_cents / rows[0].amount_cents}
                onPress={() => onOpen(id)}
              />
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    flexGrow: 1,
    gap: spacing['space-8'],
    paddingTop: spacing['space-16'],
    paddingHorizontal: spacing['space-20'],
    paddingBottom: spacing['space-20'],
    borderTopLeftRadius: radius['r-sheet'],
    borderTopRightRadius: radius['r-sheet'],
  },
  empty: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: spacing['space-24'],
  },
});
