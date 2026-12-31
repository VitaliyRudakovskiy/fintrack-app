import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { TabBar, type TabKey } from '@/components/ui/TabBar';
import { spacing } from '@/theme/layout';

import type { DemoSection } from './types';

const KEYS: readonly TabKey[] = ['home', 'ops', 'save', 'report'];

function TabBarDemo() {
  const [active, setActive] = useState<TabKey>('home');
  const [selects, setSelects] = useState(0);
  const [adds, setAdds] = useState(0);

  const select = (key: TabKey) => {
    setActive(key);
    setSelects(selects + 1);
  };

  return (
    <View style={styles.screen}>
      <View style={styles.list}>
        {KEYS.map((key) => (
          <TabBar key={key} active={key} onSelect={() => {}} onAdd={() => {}} />
        ))}
      </View>
      <View>
        <View style={styles.counter}>
          <AppText variant="body">{`Выбран ${active}, нажатий: ${selects}, «+»: ${adds}`}</AppText>
        </View>
        <TabBar active={active} onSelect={select} onAdd={() => setAdds(adds + 1)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'space-between',
  },
  list: {
    gap: spacing['space-12'],
    paddingTop: spacing['space-12'],
  },
  counter: {
    paddingHorizontal: spacing['space-20'],
    paddingBottom: spacing['space-12'],
  },
});

const section: DemoSection = {
  id: 'tab-bar',
  title: 'TabBar',
  Component: TabBarDemo,
  layout: 'full',
};
export default section;
