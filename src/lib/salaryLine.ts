import { formatDayMonth, nextSalary, type ISODate } from './dates';
import { withWord, type WordForms } from './money';

const DAYS: WordForms = ['день', 'дня', 'дней'];

type SalaryLineInput = {
  salaryDates: readonly number[];
  today: ISODate;
  balanceCents: number;
};

/** Подпись под балансом; null: сказать нечего. */
export function salaryLine({ salaryDates, today, balanceCents }: SalaryLineInput): string | null {
  const salary = nextSalary(salaryDates, today);
  const minus = balanceCents < 0;
  if (!salary) return minus ? 'Вы в минусе.' : null;

  const { days, date } = salary;
  const when = days === 0 ? 'сегодня' : days === 1 ? 'завтра' : `через ${withWord(days, DAYS)}`;
  if (minus) return `Вы в минусе. Зарплата ${when}`;
  return days === 0 ? `Зарплата ${when}` : `Зарплата ${when}, ${formatDayMonth(date)}`;
}
