import { queryKeys } from '@/api/keys';
import { useSlowFirstLoad } from '@/api/slowRequests';
import { TabScreen } from '@/components/navigation/TabScreen';
import { TabTitle } from '@/components/navigation/TabTitle';
import { OperationList } from '@/components/operations/OperationList';
import { PeriodChip } from '@/components/period/PeriodChip';
import { WakingNotice } from '@/components/status/WakingNotice';
import { usePeriod } from '@/lib/period';

export default function OperationsScreen() {
  const { from, to } = usePeriod();
  const waking = useSlowFirstLoad([
    queryKeys.transactions.pages({ from, to }),
    queryKeys.categories,
  ]);
  return (
    <TabScreen footer={waking ? <WakingNotice /> : undefined}>
      <TabTitle right={<PeriodChip />}>Операции</TabTitle>
      <OperationList from={from} to={to} />
    </TabScreen>
  );
}
