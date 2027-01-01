import { formatDayMonth, nextSalary, type ISODate } from './dates';
import { withWord, type WordForms } from './money';

const DAYS: WordForms = ['день', 'дня', 'дней'];

type SalaryLineInput = {
  salaryDates: readonly number[];
  today: ISODate;
  balanceCents: number;
};

/** Подпись под балансом; null: сказать нечего. */
export function salaryLine({ salaryDates, today }: SalaryLineInput): string | null {
  const salary = nextSalary(salaryDates, today);
  if (!salary) return null;

  const { days, date } = salary;
  if (days === 0) return 'Зарплата сегодня';
  const when = days === 1 ? 'завтра' : `через ${withWord(days, DAYS)}`;
  return `Зарплата ${when}, ${formatDayMonth(date)}`;
}
