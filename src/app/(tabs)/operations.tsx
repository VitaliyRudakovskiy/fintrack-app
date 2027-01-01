import { queryKeys } from '@/api/keys';
import { useSlowFirstLoad } from '@/api/slowRequests';
import { TabScreen } from '@/components/navigation/TabScreen';
import { TabTitle } from '@/components/navigation/TabTitle';
import { FilterChips } from '@/components/operations/FilterChips';
import { OperationList } from '@/components/operations/OperationList';
import { PeriodChip } from '@/components/period/PeriodChip';
import { WakingNotice } from '@/components/status/WakingNotice';
import { filterQuery, useOperationFilters } from '@/lib/operationFilters';
import { usePeriod } from '@/lib/period';

export default function OperationsScreen() {
  const { from, to } = usePeriod();
  const query = filterQuery(useOperationFilters().filters);
  const waking = useSlowFirstLoad([
    queryKeys.transactions.pages({ from, to, ...query }),
    queryKeys.categories,
  ]);
  return (
    <TabScreen footer={waking ? <WakingNotice /> : undefined}>
      <TabTitle right={<PeriodChip />}>Операции</TabTitle>
      <FilterChips />
      {/* С новыми фильтрами список другой и начинается сверху. */}
      <OperationList key={JSON.stringify(query)} from={from} to={to} filters={query} />
    </TabScreen>
  );
}
