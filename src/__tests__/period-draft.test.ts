import { dateFieldLabel, isFutureMonth, selectedMonth } from '@/components/period/periodDraft';

const TODAY = '2026-12-30';

test.each([
  ['2026-12-01', '2026-12-31', { year: 2026, month: 12 }],
  ['2024-02-01', '2024-02-29', { year: 2024, month: 2 }],
  ['2026-12-01', '2026-12-30', null],
  ['2026-12-02', '2026-12-31', null],
  ['2026-11-01', '2026-12-31', null],
  ['2025-12-01', '2026-12-31', null],
  ['2026-12-31', '2026-12-01', null],
])('%s – %s: месяц %j', (from, to, month) => {
  expect(selectedMonth({ from, to })).toEqual(month);
});

test.each([
  [2026, 12, false],
  [2026, 1, false],
  [2025, 12, false],
  [2027, 1, true],
])('%d-%d при сегодня 30 декабря 2026, будущий: %s', (year, month, future) => {
  expect(isFutureMonth({ year, month }, TODAY)).toBe(future);
});

test('текущий месяц доступен с первого дня, следующий нет', () => {
  expect(isFutureMonth({ year: 2026, month: 3 }, '2026-03-01')).toBe(false);
  expect(isFutureMonth({ year: 2026, month: 4 }, '2026-03-31')).toBe(true);
});

test('год в поле даты только чужой', () => {
  expect(dateFieldLabel('2026-12-01', TODAY)).toBe('1 декабря');
  expect(dateFieldLabel('2025-12-31', TODAY)).toBe('31 декабря 2025');
});
