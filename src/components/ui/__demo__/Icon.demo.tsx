import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Icon, categoryIconNames, type IconColor } from '@/components/ui/Icon';
import { interfaceIcons } from '@/components/ui/icons/interface';
import { spacing } from '@/theme/layout';

import type { DemoSection } from './types';

const CELL_WIDTH = 100;

const CATEGORY_COLORS = [
  'cat-food',
  'cat-home',
  'cat-cafe',
  'cat-move',
  'cat-health',
  'cat-gift',
  'cat-fun',
  'cat-other',
] as const;

function Cell({
  name,
  label = String(name),
  color,
}: {
  name: string | null;
  label?: string;
  color?: IconColor;
}) {
  return (
    <View style={styles.cell}>
      <View style={styles.pair}>
        <Icon name={name} color={color} />
        <Icon name={name} color={color} filled />
      </View>
      <AppText variant="tileLabel" color="ink-2" align="center">
        {label}
      </AppText>
    </View>
  );
}

function IconDemo() {
  return (
    <View style={styles.groups}>
      <AppText variant="headline">Категории</AppText>
      <View style={styles.grid}>
        {categoryIconNames.map((name) => (
          <Cell key={name} name={name} />
        ))}
      </View>
      <AppText variant="headline">Интерфейс</AppText>
      <View style={styles.grid}>
        {Object.keys(interfaceIcons).map((name) => (
          <Cell key={name} name={name} />
        ))}
      </View>
      <AppText variant="headline">Нет такого значка</AppText>
      <View style={styles.grid}>
        <Cell name={null} />
        <Cell name="unknown" />
      </View>
      <AppText variant="headline">Цвета категорий</AppText>
      <View style={styles.grid}>
        {CATEGORY_COLORS.map((color) => (
          <Cell key={color} name="paw-print" label={color} color={color} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  groups: {
    gap: spacing['space-16'],
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing['space-8'],
    rowGap: spacing['space-16'],
  },
  cell: {
    width: CELL_WIDTH,
    alignItems: 'center',
    gap: spacing['space-8'],
  },
  pair: {
    flexDirection: 'row',
    gap: spacing['space-12'],
  },
});

const section: DemoSection = { id: 'icon', title: 'Icon', Component: IconDemo };
export default section;
