import { TabScreen } from '@/components/navigation/TabScreen';
import { TabTitle } from '@/components/navigation/TabTitle';
import { OperationList } from '@/components/operations/OperationList';
import { usePeriod } from '@/lib/period';

export default function OperationsScreen() {
  const { from, to } = usePeriod();
  return (
    <TabScreen>
      <TabTitle>Операции</TabTitle>
      <OperationList from={from} to={to} />
    </TabScreen>
  );
}
