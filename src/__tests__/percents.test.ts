import { percentLabels } from '@/components/report/percents';

const sum = (labels: string[]) =>
  labels.reduce((total, label) => total + (label === '<1%' ? 0 : Number.parseInt(label, 10)), 0);

test.each<[string, number[], string[]]>([
  ['поровну на три', [1, 1, 1], ['34%', '33%', '33%']],
  ['меньше процента', [1000, 1], ['100%', '<1%']],
  ['одна категория', [500], ['100%']],
  ['полпроцента', [995, 5], ['100%', '<1%']],
  ['ровно процент', [99, 1], ['99%', '1%']],
  [
    'остаток большей дробной части',
    [62000, 53425, 31000, 18640, 14260, 8790],
    ['33%', '28%', '16%', '10%', '8%', '5%'],
  ],
  ['пусто', [], []],
])('%s', (_name, amounts, expected) => {
  expect(percentLabels(amounts)).toEqual(expected);
});

test('больше ста равных категорий: все меньше процента', () => {
  expect(new Set(percentLabels(Array(101).fill(7)))).toEqual(new Set(['<1%']));
});

test('видимые проценты всегда складываются в 100', () => {
  const cases = [
    // Мелких долей столько, что остаток больше числа видимых.
    [5000, ...Array(600).fill(40)],
    [3000, 2000, ...Array(150).fill(33)],
    [1, 2, 3, 4, 5, 6, 7],
    [99999999999, 1, 33333333333],
    Array(100).fill(1),
  ];
  for (const amounts of cases) expect(sum(percentLabels(amounts))).toBe(100);
});
