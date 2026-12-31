import { Children, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { selectionProps } from '@/lib/a11y';
import { categoryColor } from '@/theme/category-color';
import { opacity, radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';
import { Icon } from './Icon';

const PLATE_HEIGHT = 48;
const NAME_GAP = 6;
const NAME_MAX_SCALE = 1.3;
const COLUMNS = 4;
const GRID_GAP = 10;

type CategoryTileProps = {
  name: string;
  icon?: string | null;
  /** Светлый цвет категории из API. */
  color?: string | null;
  selected?: boolean;
  onPress: () => void;
  disabled?: boolean;
};

export function CategoryTile({
  name,
  icon,
  color,
  selected = false,
  onPress,
  disabled = false,
}: CategoryTileProps) {
  const { colors, scheme } = useTheme();
  const tint = color ? categoryColor(color, scheme) : colors['cat-other'];

  return (
    <Pressable
      accessibilityRole="button"
      aria-label={name}
      {...selectionProps(selected)}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <View style={[styles.plate, { backgroundColor: selected ? tint : colors['surface-2'] }]}>
        <Icon name={icon} color={selected ? 'surface' : tint} filled={selected} />
      </View>
      <View style={styles.name}>
        <AppText
          variant={selected ? 'tileLabelSelected' : 'tileLabel'}
          color={selected ? 'ink' : 'ink-2'}
          align="center"
          numberOfLines={1}
          maxScale={NAME_MAX_SCALE}
        >
          {name}
        </AppText>
      </View>
    </Pressable>
  );
}

type TileGridProps = {
  children: ReactNode;
  /** Плитки, которые не вошли в ряды, не показываются. */
  rows?: 1 | 2;
};

export function TileGrid({ children, rows = 2 }: TileGridProps) {
  const tiles = Children.toArray(children).slice(0, rows * COLUMNS);
  const starts = Array.from({ length: Math.ceil(tiles.length / COLUMNS) }, (_, row) => row * COLUMNS);

  return (
    <View style={styles.grid}>
      {starts.map((start) => (
        <View key={start} style={styles.row}>
          {/* Пустые ячейки держат ширину колонок в неполном ряду. */}
          {Array.from({ length: COLUMNS }, (_, column) => (
            <View key={column} style={styles.cell}>
              {tiles[start + column]}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    gap: NAME_GAP,
  },
  plate: {
    height: PLATE_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius['r-button'],
  },
  name: {
    // Название шире плитки за счёт промежутка: иначе на 360 не помещается «Подработка».
    marginHorizontal: -spacing['space-4'],
  },
  pressed: {
    opacity: opacity.pressed,
  },
  disabled: {
    opacity: opacity.disabled,
  },
  grid: {
    gap: GRID_GAP,
  },
  row: {
    flexDirection: 'row',
    gap: GRID_GAP,
  },
  cell: {
    flex: 1,
  },
});
