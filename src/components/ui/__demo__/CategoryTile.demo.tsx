import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { CategoryTile, TileGrid } from '@/components/ui/CategoryTile';
import { palettes } from '@/theme/colors';
import { spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import type { DemoSection } from './types';

type Sample = { name: string; icon: string | null; color: string | null };

// Цвета приходят из API светлыми, поэтому и здесь берутся из светлой палитры.
const { light } = palettes;

const CATEGORIES: Sample[] = [
  { name: 'Продукты', icon: 'shopping-cart', color: light['cat-food'] },
  { name: 'Кафе', icon: 'coffee', color: light['cat-cafe'] },
  { name: 'Транспорт', icon: 'taxi', color: light['cat-move'] },
  { name: 'Жильё', icon: 'house-line', color: light['cat-home'] },
  { name: 'Здоровье', icon: 'first-aid-kit', color: light['cat-health'] },
  { name: 'Подарки', icon: 'gift', color: light['cat-gift'] },
  { name: 'Досуг', icon: 'film-slate', color: light['cat-fun'] },
];

const NAMES: Sample[] = [
  { name: 'Подработка', icon: 'briefcase', color: light['cat-move'] },
  { name: 'Подработка ', icon: 'laptop', color: light['cat-home'] },
  { name: 'Коммунальные платежи', icon: 'house-line', color: light['cat-home'] },
  { name: 'Другое', icon: null, color: null },
];

function Tiles({ samples, initial, rows }: { samples: Sample[]; initial: string; rows?: 1 | 2 }) {
  const { colors } = useTheme();
  const [selected, setSelected] = useState(initial);
  const all = { name: 'Все', icon: 'squares-four', color: colors.ink };
  const tiles = samples === NAMES ? samples : [...samples, all];

  return (
    <TileGrid rows={rows}>
      {tiles.map((sample) => (
        <CategoryTile
          key={sample.name}
          {...sample}
          selected={sample.name === selected}
          onPress={() => setSelected(sample.name)}
        />
      ))}
    </TileGrid>
  );
}

function CategoryTileDemo() {
  return (
    <View style={styles.list}>
      <AppText variant="headline">Два ряда</AppText>
      <Tiles samples={CATEGORIES} initial="Продукты" />

      <AppText variant="headline">Один ряд</AppText>
      <Tiles samples={CATEGORIES.slice(0, 3)} initial="Продукты" rows={1} />

      <AppText variant="headline">Названия, без цвета и значка</AppText>
      <Tiles samples={NAMES} initial="Подработка" rows={1} />

      <AppText variant="headline">Неактивные, неполный ряд</AppText>
      <TileGrid>
        <CategoryTile {...CATEGORIES[0]} selected disabled onPress={() => {}} />
        <CategoryTile {...CATEGORIES[1]} disabled onPress={() => {}} />
      </TileGrid>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing['space-12'],
  },
});

const section: DemoSection = {
  id: 'category-tile',
  title: 'CategoryTile',
  Component: CategoryTileDemo,
};
export default section;
