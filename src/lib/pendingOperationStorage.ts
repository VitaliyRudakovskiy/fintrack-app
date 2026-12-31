import { monthRange } from './dates';
import { getItem, removeItem } from './storage';
import { STORAGE_KEYS } from './storageKeys';

type Note = { note?: string };

/** `createdAt` — миллисекунды Unix. */
type Base = { key: string; profileId: number; createdAt: number };

export type PendingOperation = Base &
  (
    | {
        kind: 'transaction';
        body: Note & {
          amount_cents: number;
          type: 'income' | 'expense';
          category_id: number;
          date: string;
        };
      }
    | {
        kind: 'savingsSpend';
        body: Note & { amount_cents: number; category_id: number; date: string };
      }
    | { kind: 'savingsDeposit'; body: Note & { amount_cents: number } }
    | { kind: 'goalDeposit'; goalId: number; body: Note & { amount_cents: number } }
    | { kind: 'openingBalance'; body: Note & { amount_cents: number } }
  );

export type PendingRead =
  | { status: 'ok'; operation: PendingOperation }
  | { status: 'empty' }
  | { status: 'damaged' }
  | { status: 'unavailable' };

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const ISO_DATE = /^(\d{4})-(0[1-9]|1[0-2])-(\d{2})$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositiveInteger(value: unknown): boolean {
  return Number.isSafeInteger(value) && Number(value) > 0;
}

function isUuid(value: unknown): boolean {
  return typeof value === 'string' && UUID.test(value);
}

function isExistingDate(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const match = ISO_DATE.exec(value);
  if (!match) return false;

  const [, year, month, day] = match;
  const lastDay = monthRange(Number(year), Number(month)).to.slice(-2);
  return day >= '01' && day <= lastDay;
}

export function isPendingOperation(value: unknown): value is PendingOperation {
  if (!isRecord(value)) return false;
  const { kind, key, profileId, createdAt, goalId, body } = value;
  if (!isUuid(key) || !isPositiveInteger(profileId) || !isPositiveInteger(createdAt)) return false;

  if (!isRecord(body) || !isPositiveInteger(body.amount_cents)) return false;
  if (body.note !== undefined && typeof body.note !== 'string') return false;
  const hasCategoryAndDate = isPositiveInteger(body.category_id) && isExistingDate(body.date);

  switch (kind) {
    case 'transaction':
      return hasCategoryAndDate && (body.type === 'income' || body.type === 'expense');
    case 'savingsSpend':
      return hasCategoryAndDate;
    case 'goalDeposit':
      return isPositiveInteger(goalId);
    case 'savingsDeposit':
    case 'openingBalance':
      return true;
    default:
      return false;
  }
}

function parseOperation(text: string): PendingOperation | null {
  try {
    const value: unknown = JSON.parse(text);
    return isPendingOperation(value) ? value : null;
  } catch {
    return null;
  }
}

/** Незавершённая операция из хранилища. Повреждённая запись удаляется. */
export async function readPendingOperation(): Promise<PendingRead> {
  const stored = await getItem(STORAGE_KEYS.pendingOperation);
  if (!stored.ok) return { status: 'unavailable' };
  if (stored.value === null) return { status: 'empty' };

  const operation = parseOperation(stored.value);
  if (operation) return { status: 'ok', operation };

  await removeItem(STORAGE_KEYS.pendingOperation);
  return { status: 'damaged' };
}
