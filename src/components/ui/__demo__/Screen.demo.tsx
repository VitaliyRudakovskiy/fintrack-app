import { useState, type ReactNode } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { RefreshScrollView } from '@/components/ui/RefreshScrollView';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import type { ColorName } from '@/theme/colors';
import { spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import type { DemoSection } from './types';

const NOTCH = { top: 59, right: 0, bottom: 34, left: 0 };
const FLAT = { top: 0, right: 0, bottom: 0, left: 0 };
const REFRESH_MS = 1000;
const ROWS = Array.from({ length: 30 }, (_, index) => `Строка ${index + 1}`);

const TOPS = [
  { color: 'surface', text: 'ink' },
  { color: 'personal', text: 'on-personal' },
  { color: 'savings', text: 'on-savings' },
] as const satisfies readonly { color: ColorName; text: ColorName }[];

function ScreenDemo() {
  const { colors } = useTheme();
  const [scroll, setScroll] = useState(true);
  const [list, setList] = useState(false);
  const [footer, setFooter] = useState(true);
  const [notch, setNotch] = useState(false);
  const [top, setTop] = useState<(typeof TOPS)[number]>(TOPS[1]);
  const [note, setNote] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [refreshes, setRefreshes] = useState(0);

  const onRefresh = () => {
    setRefreshing(true);
    setRefreshes((count) => count + 1);
    setTimeout(() => setRefreshing(false), REFRESH_MS);
  };

  const controls: ReactNode = (
    <View style={[styles.layer, { backgroundColor: colors[top.color] }]}>
      <AppText variant="headline" color={top.text}>{`Обновлений: ${refreshes}`}</AppText>
      <View style={styles.chips}>
        <Chip label="scroll" selected={scroll} onPress={() => setScroll(!scroll)} />
        <Chip label="FlatList" selected={list} onPress={() => setList(!list)} />
        <Chip label="footer" selected={footer} onPress={() => setFooter(!footer)} />
        <Chip label="Вырез" selected={notch} onPress={() => setNotch(!notch)} />
        {TOPS.map((item) => (
          <Chip
            key={item.color}
            label={item.color}
            selected={item === top}
            onPress={() => setTop(item)}
          />
        ))}
      </View>
    </View>
  );

  const field = (
    <View style={styles.sides}>
      <TextField label="Название" value={note} onChangeText={setNote} />
    </View>
  );

  const row = (text: string) => (
    <View key={text} style={styles.sides}>
      <AppText variant="body">{text}</AppText>
    </View>
  );

  return (
    // Отступы самой витрины уже учтены шапкой, поэтому здесь свои.
    <SafeAreaInsetsContext value={notch ? NOTCH : FLAT}>
      <Screen
        topColor={top.color}
        scroll={scroll && !list}
        refreshing={refreshing}
        onRefresh={onRefresh}
        footer={footer ? <Button title="Записать" fullWidth onPress={() => {}} /> : undefined}
      >
        {list ? (
          <FlatList
            data={ROWS}
            keyExtractor={(text) => text}
            renderItem={({ item }) => row(item)}
            ListHeaderComponent={controls}
            contentContainerStyle={styles.content}
            renderScrollComponent={(props) => (
              <RefreshScrollView {...props} refreshing={refreshing} onRefresh={onRefresh} />
            )}
          />
        ) : (
          <View style={styles.content}>
            {controls}
            {scroll ? ROWS.slice(0, 20).map(row) : null}
            {field}
          </View>
        )}
      </Screen>
    </SafeAreaInsetsContext>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing['space-16'],
    paddingBottom: spacing['space-16'],
  },
  layer: {
    gap: spacing['space-12'],
    padding: spacing['space-20'],
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing['space-8'],
  },
  sides: {
    paddingHorizontal: spacing['space-20'],
  },
});

const section: DemoSection = {
  id: 'screen',
  title: 'Screen',
  Component: ScreenDemo,
  layout: 'full',
};
export default section;
