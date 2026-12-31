import { keyboardInset } from '@/components/ui/keyboardInset';
import { indicatorShift, isPull, REFRESH_THRESHOLD } from '@/components/ui/pullToRefresh';

describe('отступ под клавиатуру', () => {
  const viewport = { height: 844, offsetTop: 0, scale: 1 };

  test.each([
    ['клавиатуры нет', viewport, 0],
    ['клавиатура 336', { ...viewport, height: 508 }, 336],
    ['Safari сдвинул страницу вверх', { ...viewport, height: 508, offsetTop: 100 }, 236],
    ['доля пикселя не клавиатура', { ...viewport, height: 843.4 }, 0],
    ['страница увеличена пальцами', { height: 422, offsetTop: 0, scale: 2 }, 0],
    ['увеличена и сдвинута', { height: 422, offsetTop: 422, scale: 2 }, 0],
  ])('%s', (_name, visible, inset) => {
    expect(keyboardInset(844, visible)).toBe(inset);
  });
});

describe('жест обновления', () => {
  test.each([
    [0, 1, true],
    [10, 11, true],
    [-10, 11, true],
    [10, 10, false],
    [0, -5, false],
    [20, 3, false],
  ])('сдвиг %i, %i: %s', (dx, dy, expected) => {
    expect(isPull(dx, dy)).toBe(expected);
  });

  test('индикатор идёт за пальцем до порога, дальше сопротивляется', () => {
    const atThreshold = indicatorShift(REFRESH_THRESHOLD);
    expect(REFRESH_THRESHOLD).toBe(64);
    expect(indicatorShift(-10)).toBe(0);
    expect(indicatorShift(0)).toBe(0);
    expect(indicatorShift(32)).toBeCloseTo(atThreshold / 2);
    expect(indicatorShift(128) - atThreshold).toBeLessThan(atThreshold / 2);
    expect(indicatorShift(128)).toBeGreaterThan(atThreshold);
  });
});
