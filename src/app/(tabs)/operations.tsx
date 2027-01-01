import { TabScreen } from '@/components/navigation/TabScreen';
import { TabTitle } from '@/components/navigation/TabTitle';
import { OperationList } from '@/components/operations/OperationList';
import { PeriodChip } from '@/components/period/PeriodChip';
import { usePeriod } from '@/lib/period';

export default function OperationsScreen() {
  const { from, to } = usePeriod();
  return (
    <TabScreen>
      <TabTitle right={<PeriodChip />}>Операции</TabTitle>
      <OperationList from={from} to={to} />
    </TabScreen>
  );
}
