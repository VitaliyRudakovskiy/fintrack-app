import { Pressable, StyleSheet, View } from 'react-native';

import { selectionProps } from '@/lib/a11y';
import { categoryColor } from '@/theme/category-color';
import { opacity, radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { Icon } from './Icon';
import { iconNameRu } from './iconNames.ru';

const HEIGHT = 48;
const GAP = spacing['space-8'];
// Чуть меньше шестой части: из-за округления шестая ячейка ушла бы на новый ряд.
const CELL_WIDTH = '16.66%';

type IconPickerProps = {
  icons: readonly string[];
  /** Значка нет в icons: он стоит первым. null: ничего не выбрано. */
  value: string | null;
  /** Светлый цвет категории из API. */
  color: string | null;
  onChange: (name: string) => void;
};

export function IconPicker({ icons, value, color, onChange }: IconPickerProps) {
  const { colors, scheme } = useTheme();
  const tint = color ? categoryColor(color, scheme) : colors['cat-other'];
  const names = value && !icons.includes(value) ? [value, ...icons] : icons;

  return (
    <View style={styles.grid}>
      {names.map((name) => {
        const selected = name === value;
        return (
          <View key={name} style={styles.cell}>
            <Pressable
              accessibilityRole="button"
              aria-label={iconNameRu(name)}
              {...selectionProps(selected)}
              onPress={() => onChange(name)}
              style={({ pressed }) => [
                styles.icon,
                { backgroundColor: selected ? tint : colors['surface-2'] },
                pressed && styles.pressed,
              ]}
            >
              <Icon name={name} color={selected ? 'surface' : 'ink-2'} />
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: GAP,
    marginHorizontal: -GAP / 2,
  },
  cell: {
    width: CELL_WIDTH,
    paddingHorizontal: GAP / 2,
  },
  icon: {
    height: HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius['r-control'],
  },
  pressed: {
    opacity: opacity.pressed,
  },
});
