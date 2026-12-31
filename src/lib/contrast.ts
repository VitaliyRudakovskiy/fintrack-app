import { onColor } from '@/theme/colors';

/** Наименьший контраст обычного текста по WCAG AA. */
const MIN_CONTRAST = 4.5;

function luminance(hex: string): number {
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** Контраст двух цветов #RRGGBB: от 1 до 21. */
export function contrastRatio(a: string, b: string): number {
  const [darker, lighter] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Цвет текста, который читается на фоне #RRGGBB. */
export function readableOn(background: string) {
  if (contrastRatio(onColor.light, background) >= MIN_CONTRAST) return onColor.light;
  // На средних тонах не хватает ни белого, ни тёмного: остаётся чёрный.
  return contrastRatio(onColor.dark, background) >= MIN_CONTRAST ? onColor.dark : onColor.max;
}
