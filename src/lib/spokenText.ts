import { speakAmounts } from './money';
import { spokenProps } from './spokenProps';

/** Для строки, внутри которой есть сумма: видна прежней, а сумма озвучивается словами. */
export function spokenTextProps(text: string): object | undefined {
  const spoken = speakAmounts(text);
  return spoken === text ? undefined : spokenProps(spoken);
}
