import { palettes, type ColorName, type ColorScheme, type HexColor } from './colors';

/** income: цвет готовых категорий дохода. */
const CATEGORY_NAMES = (Object.keys(palettes.light) as ColorName[]).filter(
  (name) => name.startsWith('cat-') || name === 'income',
);

const isHex = (color: string): color is HexColor => color.startsWith('#');

/** API хранит светлый цвет категории; для тёмной темы нужна пара с тем же именем. */
export function categoryColor(hex: string, scheme: ColorScheme): HexColor {
  const wanted = hex.toUpperCase();
  const name = CATEGORY_NAMES.find((key) => palettes.light[key] === wanted);
  if (name) return palettes[scheme][name];
  return isHex(hex) ? hex : palettes[scheme]['cat-other'];
}
