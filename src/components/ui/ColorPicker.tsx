import { Pressable, StyleSheet, View } from 'react-native';

import { selectionProps } from '@/lib/a11y';
import { categoryColor } from '@/theme/category-color';
import { palettes, type ColorName } from '@/theme/colors';
import { opacity, spacing, touchTarget } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

const DOT = 34;
const RING = 40;
const RING_WIDTH = 2.5;
const SELECTED_DOT = 26;
/** Первый ряд, если добавлен «Текущий цвет»; остальные ряды по четыре. */
const FIRST_ROW_WITH_OWN = 5;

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

const isOwn = (color: string | null): color is string =>
  color !== null && HEX.test(color) && !SWATCHES.some(({ hex }) => same(hex, color));

type ColorPickerProps = {
  /** Светлый цвет категории из API. Цвета нет среди восьми: он стоит первым. */
  value: string | null;
  /** С этого цвета начали: если его нет среди восьми, он остаётся в ряду и после выбора другого. */
  initial?: string | null;
  /** Всегда светлый цвет, в тёмной теме тоже. */
  onChange: (lightHex: string) => void;
};

export function ColorPicker({ value, initial = null, onChange }: ColorPickerProps) {
  const { scheme } = useTheme();
  const current = value && HEX.test(value) ? value : null;
  const own = [initial, current].find(isOwn);

  return (
    <View style={styles.row}>
      {[...(own ? [{ hex: own, name: 'Текущий цвет' }] : []), ...SWATCHES].map(
        ({ hex, name }, index) => {
          const selected = current !== null && same(hex, current);
          const color = categoryColor(hex, scheme);
          return (
            <Pressable
              key={hex}
              accessibilityRole="button"
              aria-label={name}
              {...selectionProps(selected)}
              onPress={() => onChange(hex)}
              style={({ pressed }) => [
                styles.cell,
                own && index < FIRST_ROW_WITH_OWN ? styles.fifth : styles.quarter,
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.ring, selected && { borderColor: color }]}>
                <View
                  style={[selected ? styles.selectedDot : styles.dot, { backgroundColor: color }]}
                />
              </View>
            </Pressable>
          );
        },
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: spacing['space-8'],
  },
  cell: {
    flexGrow: 1,
    height: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Чуть меньше своей доли: из-за округления последняя ячейка ушла бы на новый ряд.
  // Остаток ряда ячейки делят поровну.
  quarter: {
    width: '24.9%',
  },
  fifth: {
    width: '19.9%',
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
