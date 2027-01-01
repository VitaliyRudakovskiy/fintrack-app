import { focusManager } from '@tanstack/react-query';
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';

import {
  monthOf,
  monthRange,
  periodLabel,
  today as minskToday,
  type ISODate,
  type Period,
} from './dates';

const CHECK_MS = 60_000;

type PeriodValue = Period & {
  label: string;
  /** Месяц от 1 до 12. Текущий месяц дальше сменится вместе с календарём, остальные нет. */
  setMonth: (year: number, month: number) => void;
  /** false: даты в обратном порядке или не даты, период прежний. */
  setRange: (from: ISODate, to: ISODate) => boolean;
  /** Открывает месяц этого дня, если его нет в периоде. Не дату пропускает. */
  showDate: (date: string) => void;
};

const PeriodContext = createContext<PeriodValue | null>(null);

const currentDate = () => minskToday(new Date());

function isDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  // 31 февраля Date молча переносит на март.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

/** Период, общий для операций и отчёта. */
export function PeriodProvider({ children }: { children: ReactNode }) {
  const [today, setToday] = useState(currentDate);
  /** null: период не выбирали, он равен текущему месяцу. */
  const [chosen, setChosen] = useState<Period | null>(null);

  useEffect(() => {
    const check = () => setToday(currentDate());
    const timer = setInterval(check, CHECK_MS);
    // В фоне таймеры замедляются или стоят.
    const unsubscribe = focusManager.subscribe(check);
    return () => {
      clearInterval(timer);
      unsubscribe();
    };
  }, []);

  const value = useMemo<PeriodValue>(() => {
    const current = monthOf(today);
    const period = chosen ?? monthRange(current.year, current.month);
    const setMonth: PeriodValue['setMonth'] = (year, number) => {
      const now = currentDate();
      const current = monthOf(now);
      const isCurrent = year === current.year && number === current.month;
      setToday(now);
      setChosen(isCurrent ? null : monthRange(year, number));
    };
    return {
      ...period,
      label: periodLabel(period, today),
      setMonth,
      showDate: (date) => {
        if (!isDate(date) || (date >= period.from && date <= period.to)) return;
        const { year, month } = monthOf(date);
        setMonth(year, month);
      },
      setRange: (from, to) => {
        if (!isDate(from) || !isDate(to) || from > to) return false;
        setChosen({ from, to });
        return true;
      },
    };
  }, [today, chosen]);

  return <PeriodContext value={value}>{children}</PeriodContext>;
}

export function usePeriod(): PeriodValue {
  const period = use(PeriodContext);
  if (!period) {
    throw new Error('usePeriod вызван вне PeriodProvider');
  }
  return period;
}
