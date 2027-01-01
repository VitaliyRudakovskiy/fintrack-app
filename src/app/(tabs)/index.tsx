import { queryKeys } from '@/api/keys';
import { useRefreshByUser, useRefreshOnFocus } from '@/api/refresh';
import { GoalsLayer, PersonalLayer, SavingsLayer } from '@/components/home/BalanceLayers';
import { TabScreen } from '@/components/navigation/TabScreen';
import { LayerStack, MoneyLayer } from '@/components/ui/MoneyLayer';

const KEYS = [queryKeys.me, queryKeys.savings, queryKeys.goals.all];

export default function HomeScreen() {
  useRefreshOnFocus(KEYS);
  const { refreshing, onRefresh } = useRefreshByUser(KEYS);

  return (
    <TabScreen topColor="personal" scroll refreshing={refreshing} onRefresh={onRefresh}>
      <LayerStack fill>
        <PersonalLayer />
        <SavingsLayer />
        <GoalsLayer />
        <MoneyLayer tone="surface" />
      </LayerStack>
    </TabScreen>
  );
}
