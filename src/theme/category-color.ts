import { palettes, type ColorName, type ColorScheme, type HexColor } from './colors';

const CATEGORY_NAMES = (Object.keys(palettes.light) as ColorName[]).filter((name) =>
  name.startsWith('cat-'),
);

const isHex = (color: string): color is HexColor => color.startsWith('#');

/** API хранит светлый цвет категории; для тёмной темы нужна пара с тем же именем. */
export function categoryColor(hex: string, scheme: ColorScheme): HexColor {
  const wanted = hex.toUpperCase();
  const name = CATEGORY_NAMES.find((key) => palettes.light[key] === wanted);
  if (name) return palettes[scheme][name];
  return isHex(hex) ? hex : palettes[scheme]['cat-other'];
}
