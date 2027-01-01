import { queryKeys } from '@/api/keys';
import { useRefreshByUser, useRefreshOnFocus } from '@/api/refresh';
import { useSlowFirstLoad } from '@/api/slowRequests';
import { GoalsLayer, PersonalLayer, SavingsLayer } from '@/components/home/BalanceLayers';
import { RECENT, RecentOperations } from '@/components/home/RecentOperations';
import { TabScreen } from '@/components/navigation/TabScreen';
import { LayerStack } from '@/components/ui/MoneyLayer';

const KEYS = [
  queryKeys.me,
  queryKeys.savings,
  queryKeys.goals.all,
  queryKeys.transactions.all,
  queryKeys.categories,
  queryKeys.profiles,
];
const MAIN_KEYS = [
  queryKeys.me,
  queryKeys.savings,
  queryKeys.goals.list,
  queryKeys.transactions.list(RECENT),
];

export default function HomeScreen() {
  useRefreshOnFocus(KEYS);
  const { refreshing, onRefresh } = useRefreshByUser(KEYS);
  const waking = useSlowFirstLoad(MAIN_KEYS);

  return (
    <TabScreen
      topColor="personal"
      scroll
      refreshing={refreshing}
      onRefresh={onRefresh}
      waking={waking}
    >
      <LayerStack fill>
        <PersonalLayer />
        <SavingsLayer />
        <GoalsLayer />
        <RecentOperations />
      </LayerStack>
    </TabScreen>
  );
}
