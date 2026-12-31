import { palettes, type ColorName, type ColorScheme } from './colors';

const CATEGORY_NAMES = (Object.keys(palettes.light) as ColorName[]).filter((name) =>
  name.startsWith('cat-'),
);

/** API хранит светлый цвет категории; для тёмной темы нужна пара с тем же именем. */
export function categoryColor(hex: string, scheme: ColorScheme): string {
  const wanted = hex.toUpperCase();
  const name = CATEGORY_NAMES.find((key) => palettes.light[key] === wanted);
  return name ? palettes[scheme][name] : hex;
}
