import { Pressable, StyleSheet, View } from 'react-native';

import { selectionProps } from '@/lib/a11y';
import { categoryColor } from '@/theme/category-color';
import { palettes, type ColorName } from '@/theme/colors';
import { opacity, touchTarget } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

const DOT = 34;
const RING = 40;
const RING_WIDTH = 2.5;
const SELECTED_DOT = 26;
// Чуть меньше восьмой части: из-за округления восьмая ячейка ушла бы на новый ряд.
const CELL_WIDTH = '12.49%';

const NAMES = {
  'cat-food': 'Зелёный',
  'cat-home': 'Коричневый',
  'cat-cafe': 'Оранжевый',
  'cat-move': 'Синий',
  'cat-health': 'Красный',
  'cat-gift': 'Фиолетовый',
  'cat-fun': 'Горчичный',
  'cat-other': 'Серый',
} as const satisfies Partial<Record<ColorName, string>>;

type Swatch = { hex: string; name: string };

const SWATCHES: readonly Swatch[] = (Object.keys(NAMES) as (keyof typeof NAMES)[]).map((key) => ({
  hex: palettes.light[key],
  name: NAMES[key],
}));

const HEX = /^#[\da-f]{6}$/i;
const same = (a: string, b: string) => a.toUpperCase() === b.toUpperCase();

type ColorPickerProps = {
  /** Светлый цвет категории из API. Цвета нет среди восьми: он стоит первым. */
  value: string | null;
  /** Всегда светлый цвет, в тёмной теме тоже. */
  onChange: (lightHex: string) => void;
};

export function ColorPicker({ value, onChange }: ColorPickerProps) {
  const { scheme } = useTheme();
  const current = value && HEX.test(value) ? value : null;
  const own =
    current && !SWATCHES.some(({ hex }) => same(hex, current))
      ? [{ hex: current, name: 'Текущий цвет' }]
      : [];

  return (
    <View style={styles.row}>
      {[...own, ...SWATCHES].map(({ hex, name }) => {
        const selected = current !== null && same(hex, current);
        const color = categoryColor(hex, scheme);
        return (
          <Pressable
            key={hex}
            accessibilityRole="button"
            aria-label={name}
            {...selectionProps(selected)}
            onPress={() => onChange(hex)}
            style={({ pressed }) => [styles.cell, pressed && styles.pressed]}
          >
            <View style={[styles.ring, selected && { borderColor: color }]}>
              <View
                style={[selected ? styles.selectedDot : styles.dot, { backgroundColor: color }]}
              />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: CELL_WIDTH,
    height: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: opacity.pressed,
  },
  ring: {
    width: RING,
    height: RING,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: RING_WIDTH,
    borderColor: 'transparent',
    borderRadius: RING / 2,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
  },
  selectedDot: {
    width: SELECTED_DOT,
    height: SELECTED_DOT,
    borderRadius: SELECTED_DOT / 2,
  },
});
