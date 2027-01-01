import { salaryLine } from '@/lib/salaryLine';

const line = (today: string, salaryDates: number[], balanceCents = 100) =>
  salaryLine({ today, salaryDates, balanceCents });

test.each([
  ['2026-12-30', [5], 'Зарплата через 6 дней, 5 января'],
  ['2026-12-20', [20], 'Зарплата сегодня'],
  ['2026-12-31', [1], 'Зарплата завтра, 1 января'],
  ['2026-12-03', [5, 20], 'Зарплата через 2 дня, 5 декабря'],
  ['2026-12-06', [5, 20], 'Зарплата через 14 дней, 20 декабря'],
  ['2026-12-09', [20, 5], 'Зарплата через 11 дней, 20 декабря'],
  ['2026-12-04', [25], 'Зарплата через 21 день, 25 декабря'],
  ['2027-02-26', [31], 'Зарплата через 2 дня, 28 февраля'],
])('%s, дни %j: «%s»', (today, dates, expected) => {
  expect(line(today, dates)).toBe(expected);
  expect(line(today, dates, 0)).toBe(expected);
});

test('дней зарплаты нет: строки нет', () => {
  expect(line('2026-12-30', [])).toBeNull();
});
