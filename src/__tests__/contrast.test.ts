import { contrastRatio, readableOn } from '@/lib/contrast';

test('формула WCAG на известных парах', () => {
  expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
  expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 5);
  expect(contrastRatio('#2B5F8A', '#2b5f8a')).toBe(1);
  // Известная граница: #767676 проходит AA на белом, #777777 уже нет.
  expect(contrastRatio('#767676', '#FFFFFF')).toBeCloseTo(4.54, 2);
  expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
});

test.each([
  ['#8A3B5C', '#FFFFFF'],
  ['#2B5F8A', '#FFFFFF'],
  ['#000000', '#FFFFFF'],
  ['#F2C14E', '#14211D'],
  ['#BBD3E8', '#14211D'],
  ['#FFFFFF', '#14211D'],
  ['#777777', '#000000'],
])('на %s буква %s', (background, expected) => {
  expect(readableOn(background)).toBe(expected);
});

test('контраст не ниже 4,5 на любом цвете', () => {
  const channel = Array.from({ length: 18 }, (_, step) =>
    (step * 15).toString(16).padStart(2, '0'),
  );
  let worst = Infinity;
  for (const red of channel) {
    for (const green of channel) {
      for (const blue of channel) {
        const background = `#${red}${green}${blue}`;
        worst = Math.min(worst, contrastRatio(readableOn(background), background));
      }
    }
  }
  expect(worst).toBeGreaterThanOrEqual(4.5);
});
