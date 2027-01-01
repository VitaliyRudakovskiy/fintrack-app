import { router } from 'expo-router';
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';

import { TabBar, type TabKey } from '@/components/ui/TabBar';
import { OperationFiltersProvider } from '@/lib/operationFilters';
import { PeriodProvider } from '@/lib/period';

const ROUTES: Record<TabKey, string> = {
  home: 'index',
  ops: 'operations',
  save: 'savings',
  report: 'report',
};
const KEYS = Object.keys(ROUTES) as TabKey[];

export default function TabsLayout() {
  return (
    <PeriodProvider>
      <OperationFiltersProvider>
        <Tabs
          backBehavior="history"
          screenOptions={{ headerShown: false, title: 'FinTrack' }}
          tabBar={(props) => <Menu {...props} />}
        >
          {KEYS.map((key) => (
            <Tabs.Screen key={key} name={ROUTES[key]} />
          ))}
        </Tabs>
      </OperationFiltersProvider>
    </PeriodProvider>
  );
}

function Menu({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const current = state.routes[state.index];

  const select = (key: TabKey) => {
    const target = state.routes.find((route) => route.name === ROUTES[key]);
    if (!target) return;
    const event = emitter.emit({ type: 'tabPress', target: target.key, canPreventDefault: true });
    if (target.key !== current.key && !event.defaultPrevented) navigateToTab(target.key);
  };

  return (
    <TabBar
      active={KEYS.find((key) => ROUTES[key] === current.name) ?? 'home'}
      onSelect={select}
      // navigate, а не push: второе нажатие не откроет ещё один экран.
      onAdd={() => router.navigate('/operation/new')}
    />
  );
}
