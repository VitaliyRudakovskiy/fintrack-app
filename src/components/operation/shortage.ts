import type { Source } from './operationDraft';

/** Сколько копеек не хватает в копилке; null: хватает или остаток неизвестен. */
export function shortageCents(
  source: Source,
  amountCents: number,
  balanceCents: number | undefined,
): number | null {
  // Личный баланс может уйти в минус.
  if (source !== 'savings' || balanceCents === undefined || amountCents <= balanceCents)
    return null;
  return amountCents - balanceCents;
}
