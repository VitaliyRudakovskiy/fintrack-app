/** «5 и 20»: дни месяца по возрастанию без повторов. */
export function salaryDatesLabel(salaryDates: readonly number[]): string {
  const days = [...new Set(salaryDates)].sort((left, right) => left - right);
  if (days.length === 0) return 'Не заданы';
  const last = days[days.length - 1];
  const others = days.slice(0, -1).join(', ');
  return others ? `${others} и ${last}` : String(last);
}
