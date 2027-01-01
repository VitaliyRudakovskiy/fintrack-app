import { queryKeys } from '@/api/keys';
import { useRefreshByUser, useRefreshOnFocus } from '@/api/refresh';
import { useSlowFirstLoad } from '@/api/slowRequests';
import { TabScreen } from '@/components/navigation/TabScreen';
import { SavingsLayer } from '@/components/savings/SavingsLayer';
import { LayerStack, MoneyLayer } from '@/components/ui/MoneyLayer';

const KEYS = [queryKeys.savings, queryKeys.savingsDeposits.all];

export default function SavingsScreen() {
  useRefreshOnFocus(KEYS);
  const { refreshing, onRefresh } = useRefreshByUser(KEYS);
  const waking = useSlowFirstLoad(KEYS);

  return (
    <TabScreen
      topColor="savings"
      scroll
      refreshing={refreshing}
      onRefresh={onRefresh}
      waking={waking}
    >
      <LayerStack fill>
        <SavingsLayer />
        <MoneyLayer tone="goal" />
      </LayerStack>
    </TabScreen>
  );
}
