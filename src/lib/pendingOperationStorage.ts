import { monthRange } from './dates';
import { getItem, removeItem, setItem } from './storage';
import { pendingOperationKey, STORAGE_KEYS, type StorageKey } from './storageKeys';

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

const COMMON = STORAGE_KEYS.pendingOperation;

async function readAt(place: StorageKey): Promise<PendingRead> {
  const stored = await getItem(place);
  if (!stored.ok) return { status: 'unavailable' };
  if (stored.value === null) return { status: 'empty' };
  const operation = parseOperation(stored.value);
  return operation ? { status: 'ok', operation } : { status: 'damaged' };
}

/** Повреждённая запись удаляется. */
async function readOwn(profileId: number): Promise<PendingRead> {
  const place = pendingOperationKey(profileId);
  const read = await readAt(place);
  const damaged =
    read.status === 'damaged' || (read.status === 'ok' && read.operation.profileId !== profileId);
  if (!damaged) return read;
  await removeItem(place);
  return { status: 'damaged' };
}

/**
 * Переносит запись профиля из прежнего общего места. Старая удаляется, только когда новая уже
 * записана: сбой на любом шаге её не теряет. Запись другого профиля ждёт своего хозяина.
 */
async function moveFromCommon(profileId: number): Promise<PendingRead> {
  const common = await readAt(COMMON);
  if (common.status === 'unavailable') return common;
  if (common.status === 'damaged') await removeItem(COMMON);

  const own = await readOwn(profileId);
  if (common.status !== 'ok' || common.operation.profileId !== profileId) return own;
  if (own.status === 'unavailable') return own;
  if (own.status === 'ok') {
    // Другая операция останется в общем месте, пока не завершится эта.
    if (own.operation.key === common.operation.key) await removeItem(COMMON);
    return own;
  }

  const text = JSON.stringify(common.operation);
  // Без своего места её нечем запереть от новой отправки.
  if (!(await setItem(pendingOperationKey(profileId), text))) return { status: 'unavailable' };
  await removeItem(COMMON);
  return common;
}

const moves = new Map<number, Promise<PendingRead>>();

/** Незавершённая операция профиля. Одновременные вызовы делят один перенос. */
export function readPendingOperation(profileId: number): Promise<PendingRead> {
  const running = moves.get(profileId);
  if (running) return running;
  const move = moveFromCommon(profileId).finally(() => moves.delete(profileId));
  moves.set(profileId, move);
  return move;
}

/**
 * Удаляет запись профиля; с key только эту операцию: другая вкладка могла уже сохранить свою.
 * Записи других профилей не трогает. false — запись осталась.
 */
export async function removePendingOperation(profileId: number, key?: string): Promise<boolean> {
  // Начатый перенос вернул бы удалённое.
  await moves.get(profileId);
  // Общее место первым: оставшись там, запись вернулась бы при следующем чтении.
  for (const place of [COMMON, pendingOperationKey(profileId)]) {
    const read = await readAt(place);
    if (read.status === 'unavailable') return false;
    if (read.status !== 'ok') continue;
    const { operation } = read;
    if (operation.profileId !== profileId || (key && operation.key !== key)) continue;
    if (!(await removeItem(place))) return false;
  }
  return true;
}
