/** Дата без времени, `YYYY-MM-DD`. */
export type ISODate = string;

export type Period = { from: ISODate; to: ISODate };

/** Месяц от 1 до 12. */
export type Month = { year: number; month: number };

type MonthNames = { nominative: string; genitive: string; short: string; shortInDate: string };

// Минск с 2011 года не переводит часы, поэтому хватает постоянного смещения без базы поясов.
const MINSK_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const EN_DASH = '\u2013';

const WEEKDAYS = [
  'Воскресенье',
  'Понедельник',
  'Вторник',
  'Среда',
  'Четверг',
  'Пятница',
  'Суббота',
];

const MONTHS: readonly MonthNames[] = [
  { nominative: 'Январь', genitive: 'января', short: 'Янв', shortInDate: 'янв' },
  { nominative: 'Февраль', genitive: 'февраля', short: 'Фев', shortInDate: 'фев' },
  { nominative: 'Март', genitive: 'марта', short: 'Мар', shortInDate: 'мар' },
  { nominative: 'Апрель', genitive: 'апреля', short: 'Апр', shortInDate: 'апр' },
  { nominative: 'Май', genitive: 'мая', short: 'Май', shortInDate: 'мая' },
  { nominative: 'Июнь', genitive: 'июня', short: 'Июн', shortInDate: 'июн' },
  { nominative: 'Июль', genitive: 'июля', short: 'Июл', shortInDate: 'июл' },
  { nominative: 'Август', genitive: 'августа', short: 'Авг', shortInDate: 'авг' },
  { nominative: 'Сентябрь', genitive: 'сентября', short: 'Сен', shortInDate: 'сен' },
  { nominative: 'Октябрь', genitive: 'октября', short: 'Окт', shortInDate: 'окт' },
  { nominative: 'Ноябрь', genitive: 'ноября', short: 'Ноя', shortInDate: 'ноя' },
  { nominative: 'Декабрь', genitive: 'декабря', short: 'Дек', shortInDate: 'дек' },
];

function parse(date: ISODate) {
  return {
    year: Number(date.slice(0, 4)),
    month: Number(date.slice(5, 7)),
    day: Number(date.slice(8, 10)),
  };
}

function toUtcMs(date: ISODate): number {
  const { year, month, day } = parse(date);
  return Date.UTC(year, month - 1, day);
}

function fromUtcMs(ms: number): ISODate {
  const date = new Date(ms);
  const year = String(date.getUTCFullYear()).padStart(4, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function daysBetween(from: ISODate, to: ISODate): number {
  return (toUtcMs(to) - toUtcMs(from)) / DAY_MS;
}

/** Сегодняшняя дата в Минске. */
export function today(now: Date): ISODate {
  return fromUtcMs(now.getTime() + MINSK_OFFSET_MS);
}

/** Минская дата для времени API в UTC: `2026-12-31T12:12:52.355288Z`. */
export function toMinskDate(createdAt: string): ISODate {
  const hours = Number(createdAt.slice(11, 13));
  // Смещение кратно часу, поэтому минуты и секунды на дату не влияют.
  return fromUtcMs(toUtcMs(createdAt) + hours * 60 * 60 * 1000 + MINSK_OFFSET_MS);
}

/** «27 декабря» */
export function formatDayMonth(date: ISODate): string {
  const { month, day } = parse(date);
  return `${day} ${MONTHS[month - 1].genitive}`;
}

/** «30 декабря 2026» */
export function formatFullDate(date: ISODate): string {
  return `${formatDayMonth(date)} ${parse(date).year}`;
}

/** «30 декабря»; год добавляется, если он не текущий. */
export function formatDate(date: ISODate, today: ISODate): string {
  return parse(date).year === parse(today).year ? formatDayMonth(date) : formatFullDate(date);
}

/** «Среда, 30 декабря» */
export function formatHeader(date: ISODate): string {
  const weekday = WEEKDAYS[new Date(toUtcMs(date)).getUTCDay()];
  return `${weekday}, ${formatDayMonth(date)}`;
}

/** «сегодня», «вчера» или дата; год добавляется, если он не текущий. */
export function formatDay(
  date: ISODate,
  today: ISODate,
  { capitalize = false }: { capitalize?: boolean } = {},
): string {
  const daysAgo = daysBetween(date, today);
  if (daysAgo === 0) return capitalize ? 'Сегодня' : 'сегодня';
  if (daysAgo === 1) return capitalize ? 'Вчера' : 'вчера';
  return formatDate(date, today);
}

/** «Сегодня», «Вчера», «27 дек» или «27 дек 2025», если год не текущий. */
export function formatDayShort(date: ISODate, today: ISODate): string {
  const daysAgo = daysBetween(date, today);
  if (daysAgo === 0) return 'Сегодня';
  if (daysAgo === 1) return 'Вчера';
  const { year, month, day } = parse(date);
  const text = `${day} ${MONTHS[month - 1].shortInDate}`;
  return year === parse(today).year ? text : `${text} ${year}`;
}

export function previousDay(date: ISODate): ISODate {
  return fromUtcMs(toUtcMs(date) - DAY_MS);
}

/** «Декабрь 2026»; месяц от 1 до 12. */
export function formatMonthYear(year: number, month: number): string {
  return `${MONTHS[month - 1].nominative} ${year}`;
}

/** «Дек» для подписей графика; месяц от 1 до 12. */
export function monthShort(month: number): string {
  return MONTHS[month - 1].short;
}

/** Первый и последний день месяца; месяц от 1 до 12. */
export function monthRange(year: number, month: number): Period {
  return {
    from: fromUtcMs(Date.UTC(year, month - 1, 1)),
    // Нулевой день следующего месяца — последний день этого.
    to: fromUtcMs(Date.UTC(year, month, 0)),
  };
}

export function monthOf(date: ISODate): Month {
  const { year, month } = parse(date);
  return { year, month };
}

/** Месяц через delta месяцев, отрицательное число ведёт назад. */
export function shiftMonth({ year, month }: Month, delta: number): Month {
  return monthOf(fromUtcMs(Date.UTC(year, month - 1 + delta, 1)));
}

/** Недели месяца с понедельника; null: место вне месяца. */
export function monthGrid(year: number, month: number): (ISODate | null)[][] {
  const first = Date.UTC(year, month - 1, 1);
  const before = (new Date(first).getUTCDay() + 6) % 7;
  const count = parse(monthRange(year, month).to).day;

  return Array.from({ length: Math.ceil((before + count) / 7) }, (_week, week) =>
    Array.from({ length: 7 }, (_day, column) => {
      const index = week * 7 + column - before;
      return index >= 0 && index < count ? fromUtcMs(first + index * DAY_MS) : null;
    }),
  );
}

/** Подпись чипа: «Декабрь», «1–15 дек», «28 ноя – 5 дек»; год добавляется, если он не текущий. */
export function periodLabel(period: Period, today: ISODate): string {
  const from = parse(period.from);
  const to = parse(period.to);
  const start = `${from.day} ${MONTHS[from.month - 1].shortInDate}`;
  const end = `${to.day} ${MONTHS[to.month - 1].shortInDate}`;

  if (from.year !== to.year) return `${start} ${from.year} ${EN_DASH} ${end} ${to.year}`;

  const year = to.year === parse(today).year ? '' : ` ${to.year}`;
  if (from.month !== to.month) return `${start} ${EN_DASH} ${end}${year}`;

  const month = monthRange(from.year, from.month);
  if (period.from === month.from && period.to === month.to) {
    return `${MONTHS[from.month - 1].nominative}${year}`;
  }
  return from.day === to.day ? `${end}${year}` : `${from.day}${EN_DASH}${end}${year}`;
}

/** Ближайшая зарплата, включая сегодня; null, если чисел нет. */
export function nextSalary(
  salaryDates: readonly number[],
  today: ISODate,
): { date: ISODate; days: number } | null {
  if (salaryDates.length === 0) return null;

  const { year, month, day } = parse(today);
  const lastDay = parse(monthRange(year, month).to).day;
  const thisMonth = salaryDates
    .map((salaryDay) => Math.min(salaryDay, lastDay))
    .filter((salaryDay) => salaryDay >= day);

  let date: ISODate;
  if (thisMonth.length > 0) {
    date = fromUtcMs(Date.UTC(year, month - 1, Math.min(...thisMonth)));
  } else {
    const nextLastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    date = fromUtcMs(Date.UTC(year, month, Math.min(...salaryDates, nextLastDay)));
  }
  return { date, days: daysBetween(today, date) };
}
