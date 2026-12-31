/** На сколько надо протянуть палец, чтобы началось обновление. */
export const REFRESH_THRESHOLD = 64;

export const INDICATOR_SIZE = 40;
const INDICATOR_TOP = 16;
/** Сдвиг индикатора от места над краем до места, где он ждёт конца обновления. */
export const INDICATOR_REST = INDICATOR_SIZE + INDICATOR_TOP;

const RESISTANCE = 0.2;

export function isPull(dx: number, dy: number): boolean {
  return dy > 0 && dy > Math.abs(dx);
}

/** Сдвиг индикатора для пройденного пальцем пути. */
export function indicatorShift(distance: number): number {
  const free = Math.min(Math.max(0, distance), REFRESH_THRESHOLD);
  const extra = Math.max(0, distance - REFRESH_THRESHOLD);
  return (free / REFRESH_THRESHOLD) * INDICATOR_REST + extra * RESISTANCE;
}
