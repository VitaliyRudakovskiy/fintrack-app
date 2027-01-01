import {
  formatDay,
  formatDayMonth,
  formatDayShort,
  formatFullDate,
  formatHeader,
  formatMonthYear,
  monthGrid,
  monthOf,
  monthRange,
  monthShort,
  nextSalary,
  periodLabel,
  previousDay,
  shiftMonth,
  today,
  toMinskDate,
} from '@/lib/dates';

const TODAY = '2026-12-30';
const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

describe('today', () => {
  it.each<[now: string, expected: string]>([
    ['2026-12-30T20:59:59.999Z', '2026-12-30'],
    ['2026-12-30T21:00:00.000Z', '2026-12-31'],
    ['2026-12-31T02:00:00+05:00', '2026-12-31'],
    ['2026-12-31T21:00:00Z', '2027-01-01'],
    ['2027-02-28T21:00:00Z', '2027-03-01'],
    ['2028-02-28T21:00:00Z', '2028-02-29'],
    ['2028-02-29T21:00:00Z', '2028-03-01'],
  ])('%s: %s', (now, expected) => {
    expect(today(new Date(now))).toBe(expected);
  });
});

describe('toMinskDate', () => {
  it.each<[createdAt: string, expected: string]>([
    ['2026-12-31T12:12:52.355288Z', '2026-12-31'],
    ['2026-12-31T20:59:59.999999999Z', '2026-12-31'],
    ['2026-12-31T21:00:00Z', '2027-01-01'],
    ['2026-12-31T21:00:00.5Z', '2027-01-01'],
  ])('%s: %s', (createdAt, expected) => {
    expect(toMinskDate(createdAt)).toBe(expected);
  });
});

describe('formatHeader', () => {
  it.each<[date: string, expected: string]>([
    ['2026-12-30', 'Среда, 30 декабря'],
    ['2028-02-29', 'Вторник, 29 февраля'],
    ['2026-12-27', 'Воскресенье, 27 декабря'],
    ['2026-12-28', 'Понедельник, 28 декабря'],
    ['2026-12-31', 'Четверг, 31 декабря'],
    ['2027-01-01', 'Пятница, 1 января'],
    ['2027-01-02', 'Суббота, 2 января'],
  ])('%s: %s', (date, expected) => {
    expect(formatHeader(date)).toBe(expected);
  });
});

describe('formatDay', () => {
  it.each<[date: string, now: string, expected: string]>([
    ['2026-12-30', TODAY, 'сегодня'],
    ['2026-12-29', TODAY, 'вчера'],
    ['2026-12-27', TODAY, '27 декабря'],
    ['2025-12-30', TODAY, '30 декабря 2025'],
    ['2026-12-31', '2027-01-01', 'вчера'],
    ['2026-12-30', '2027-01-01', '30 декабря 2026'],
    ['2028-02-29', '2028-03-01', 'вчера'],
    ['2026-12-31', TODAY, '31 декабря'],
    ['2027-01-05', TODAY, '5 января 2027'],
  ])('%s при сегодня %s: %s', (date, now, expected) => {
    expect(formatDay(date, now)).toBe(expected);
  });

  it.each<[date: string, expected: string]>([
    ['2026-12-30', 'Сегодня'],
    ['2026-12-29', 'Вчера'],
  ])('%s с заглавной буквы: %s', (date, expected) => {
    expect(formatDay(date, TODAY, { capitalize: true })).toBe(expected);
  });
});

test.each([
  ['2026-12-30', TODAY, 'Сегодня'],
  ['2026-12-29', TODAY, 'Вчера'],
  ['2026-12-27', TODAY, '27 дек'],
  ['2026-05-09', TODAY, '9 мая'],
  ['2025-12-27', TODAY, '27 дек 2025'],
  ['2026-12-31', '2027-01-01', 'Вчера'],
  ['2026-12-30', '2027-01-01', '30 дек 2026'],
  ['2026-01-01', '2026-12-31', '1 янв'],
])('formatDayShort(%s) при сегодня %s: %s', (date, now, expected) => {
  expect(formatDayShort(date, now)).toBe(expected);
});

test.each([
  ['2026-12-30', '2026-12-29'],
  ['2027-01-01', '2026-12-31'],
  ['2027-03-01', '2027-02-28'],
  ['2028-03-01', '2028-02-29'],
])('previousDay(%s): %s', (date, expected) => {
  expect(previousDay(date)).toBe(expected);
});

describe('formatDayMonth и formatFullDate', () => {
  it('без года и с годом', () => {
    expect(formatDayMonth('2026-12-27')).toBe('27 декабря');
    expect(formatFullDate('2026-12-30')).toBe('30 декабря 2026');
  });

  it('склоняет все месяцы', () => {
    const labels = MONTHS.map((month) =>
      formatDayMonth(`2026-${String(month).padStart(2, '0')}-01`),
    );
    expect(labels).toEqual([
      '1 января',
      '1 февраля',
      '1 марта',
      '1 апреля',
      '1 мая',
      '1 июня',
      '1 июля',
      '1 августа',
      '1 сентября',
      '1 октября',
      '1 ноября',
      '1 декабря',
    ]);
  });
});

describe('названия месяцев', () => {
  it('formatMonthYear', () => {
    expect(MONTHS.map((month) => formatMonthYear(2026, month))).toEqual([
      'Январь 2026',
      'Февраль 2026',
      'Март 2026',
      'Апрель 2026',
      'Май 2026',
      'Июнь 2026',
      'Июль 2026',
      'Август 2026',
      'Сентябрь 2026',
      'Октябрь 2026',
      'Ноябрь 2026',
      'Декабрь 2026',
    ]);
  });

  it('monthShort', () => {
    expect(MONTHS.map(monthShort)).toEqual([
      'Янв',
      'Фев',
      'Мар',
      'Апр',
      'Май',
      'Июн',
      'Июл',
      'Авг',
      'Сен',
      'Окт',
      'Ноя',
      'Дек',
    ]);
  });
});

describe('monthRange', () => {
  it.each<[year: number, month: number, from: string, to: string]>([
    [2026, 12, '2026-12-01', '2026-12-31'],
    [2027, 2, '2027-02-01', '2027-02-28'],
    [2028, 2, '2028-02-01', '2028-02-29'],
    [2027, 4, '2027-04-01', '2027-04-30'],
  ])('%d-%d: %s .. %s', (year, month, from, to) => {
    expect(monthRange(year, month)).toEqual({ from, to });
  });
});

describe('periodLabel', () => {
  it.each<[from: string, to: string, expected: string]>([
    ['2026-12-01', '2026-12-31', 'Декабрь'],
    ['2025-12-01', '2025-12-31', 'Декабрь 2025'],
    ['2026-12-01', '2026-12-15', '1\u201315 дек'],
    ['2026-11-28', '2026-12-05', '28 ноя \u2013 5 дек'],
    ['2026-12-15', '2026-12-15', '15 дек'],
    ['2026-05-01', '2026-05-15', '1\u201315 мая'],
    ['2025-12-01', '2025-12-15', '1\u201315 дек 2025'],
    ['2025-11-28', '2025-12-05', '28 ноя \u2013 5 дек 2025'],
    ['2025-12-15', '2025-12-15', '15 дек 2025'],
    ['2025-12-28', '2026-01-05', '28 дек 2025 \u2013 5 янв 2026'],
    ['2026-11-01', '2026-12-31', '1 ноя \u2013 31 дек'],
  ])('%s .. %s: %s', (from, to, expected) => {
    expect(periodLabel({ from, to }, TODAY)).toBe(expected);
  });

  it('сокращает все месяцы', () => {
    const labels = MONTHS.map((month) => {
      const date = `2026-${String(month).padStart(2, '0')}-02`;
      return periodLabel({ from: date, to: date }, TODAY);
    });
    expect(labels).toEqual([
      '2 янв',
      '2 фев',
      '2 мар',
      '2 апр',
      '2 мая',
      '2 июн',
      '2 июл',
      '2 авг',
      '2 сен',
      '2 окт',
      '2 ноя',
      '2 дек',
    ]);
  });
});

describe('nextSalary', () => {
  it.each<[salaryDates: number[], now: string, date: string, days: number]>([
    [[5, 20], '2026-12-30', '2027-01-05', 6],
    [[5, 20], '2026-12-05', '2026-12-05', 0],
    [[5, 20], '2026-12-06', '2026-12-20', 14],
    [[20, 5], '2026-12-31', '2027-01-05', 5],
    [[31], '2027-02-01', '2027-02-28', 27],
    [[31], '2028-02-01', '2028-02-29', 28],
    [[31], '2027-04-30', '2027-04-30', 0],
    [[31], '2027-05-01', '2027-05-31', 30],
    [[30], '2027-01-31', '2027-02-28', 28],
    [[29, 30, 31], '2027-02-10', '2027-02-28', 18],
  ])('%j при сегодня %s: %s, дней %d', (salaryDates, now, date, days) => {
    expect(nextSalary(salaryDates, now)).toEqual({ date, days });
  });

  it('без дат зарплаты возвращает null', () => {
    expect(nextSalary([], TODAY)).toBeNull();
  });
});

describe('monthGrid', () => {
  const days = (year: number, month: number) => monthGrid(year, month).flat().filter(Boolean);
  const column = (year: number, month: number) => monthGrid(year, month)[0].findIndex(Boolean);

  // Название, год, месяц, дней, рядов, столбец первого дня.
  test.each([
    ['28 дней с понедельника', 2027, 2, 28, 4, 0],
    ['29 дней, високосный', 2028, 2, 29, 5, 1],
    ['30 дней с воскресенья', 2026, 11, 30, 6, 6],
    ['31 день', 2026, 12, 31, 5, 1],
    ['31 день с воскресенья', 2027, 8, 31, 6, 6],
    ['январь после границы года', 2027, 1, 31, 5, 4],
  ])('%s', (_name, year, month, count, rows, first) => {
    const grid = monthGrid(year, month);
    expect(days(year, month)).toHaveLength(count);
    expect(grid).toHaveLength(rows);
    grid.forEach((week) => {
      expect(week).toHaveLength(7);
      expect(week.some(Boolean)).toBe(true);
    });
    expect(column(year, month)).toBe(first);
    expect(days(year, month)[0]).toBe(monthRange(year, month).from);
    expect(days(year, month).at(-1)).toBe(monthRange(year, month).to);
  });

  test('понедельник всегда в первом столбце, числа идут подряд', () => {
    for (let month = 1; month <= 12; month += 1) {
      monthGrid(2026, month).forEach((week) => {
        week.forEach((day, index) => {
          if (day) expect((new Date(day).getUTCDay() + 6) % 7).toBe(index);
        });
      });
      expect(days(2026, month)).toEqual([...days(2026, month)].sort());
    }
  });
});

test.each([
  [2026, 12, 1, { year: 2027, month: 1 }],
  [2027, 1, -1, { year: 2026, month: 12 }],
  [2026, 6, 1, { year: 2026, month: 7 }],
  [2026, 6, -1, { year: 2026, month: 5 }],
])('shiftMonth: %i-%i, сдвиг %i', (year, month, delta, expected) => {
  expect(shiftMonth({ year, month }, delta)).toEqual(expected);
});

test('monthOf берёт год и месяц даты', () => {
  expect(monthOf('2026-12-30')).toEqual({ year: 2026, month: 12 });
});
