import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { queryKeys } from '@/api/keys';
import { useSlowFirstLoad } from '@/api/slowRequests';
import { TabScreen } from '@/components/navigation/TabScreen';
import { TabTitle } from '@/components/navigation/TabTitle';
import { FilterChips } from '@/components/operations/FilterChips';
import { OperationList } from '@/components/operations/OperationList';
import { PeriodChip } from '@/components/period/PeriodChip';
import { filterQuery, useOperationFilters } from '@/lib/operationFilters';
import { usePeriod } from '@/lib/period';

export default function OperationsScreen() {
  const { from, to, showDate } = usePeriod();
  const { filters, reset } = useOperationFilters();
  const query = filterQuery(filters);

  // Фильтр или период спрятали бы операцию, которую человек пришёл проверить: он ввёл бы её снова.
  const { reveal } = useLocalSearchParams<{ reveal?: string }>();
  useEffect(() => {
    if (!reveal) return;
    router.setParams({ reveal: undefined });
    reset();
    showDate(reveal);
  }, [reveal, reset, showDate]);

  const waking = useSlowFirstLoad([
    queryKeys.transactions.pages({ from, to, ...query }),
    queryKeys.categories,
  ]);
  return (
    <TabScreen waking={waking}>
      <TabTitle right={<PeriodChip />}>Операции</TabTitle>
      <FilterChips />
      {/* С новыми фильтрами список другой и начинается сверху. */}
      <OperationList key={JSON.stringify(query)} from={from} to={to} filters={query} />
    </TabScreen>
  );
}
