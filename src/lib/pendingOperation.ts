import { randomUUID } from 'expo-crypto';

import { isPendingOperation, type PendingOperation } from './pendingOperationStorage';
import { removeItem, setItem } from './storage';
import { STORAGE_KEYS } from './storageKeys';

// Сервер помнит ключ 48 часов, потом повтор спишет деньги снова. Час оставлен на запас.
export const MAX_AGE_MS = 47 * 60 * 60 * 1000;
export const CLOCK_SKEW_MS = 5 * 60 * 1000;

export type MoneyKind = PendingOperation['kind'];

export type MoneyInput<K extends MoneyKind> = Omit<
  Extract<PendingOperation, { kind: K }>,
  'kind' | 'key' | 'profileId' | 'createdAt'
>;

export type SaveResult =
  | { ok: true; operation: PendingOperation }
  | { ok: false; reason: 'key' | 'invalid' | 'storage' };

/** Запись из будущего тоже устарела: часы переводили, и её настоящий возраст неизвестен. */
export function isExpired(createdAt: number, now = Date.now()): boolean {
  return now - createdAt > MAX_AGE_MS || createdAt - now > CLOCK_SKEW_MS;
}

function createKey(): string | null {
  try {
    return randomUUID();
  } catch {
    // В браузере crypto.randomUUID есть только на HTTPS и localhost.
    return null;
  }
}

function serialize(value: object): { text: string; operation: PendingOperation } | null {
  try {
    const text = JSON.stringify(value);
    const operation: unknown = JSON.parse(text);
    return isPendingOperation(operation) ? { text, operation } : null;
  } catch {
    return null;
  }
}

/**
 * Сохраняет операцию до отправки, заменяя прежнюю запись. Отправлять нужно возвращённую
 * operation: она разобрана из записанной строки, поэтому повтор уйдёт с тем же телом.
 */
export async function savePendingOperation<K extends MoneyKind>(
  kind: K,
  profileId: number,
  input: MoneyInput<K>,
): Promise<SaveResult> {
  const key = createKey();
  if (key === null) return { ok: false, reason: 'key' };

  const saved = serialize({ ...input, kind, key, profileId, createdAt: Date.now() });
  if (!saved) return { ok: false, reason: 'invalid' };

  const stored = await setItem(STORAGE_KEYS.pendingOperation, saved.text);
  return stored ? { ok: true, operation: saved.operation } : { ok: false, reason: 'storage' };
}

/** false — запись не удалена. */
export function removePendingOperation(): Promise<boolean> {
  return removeItem(STORAGE_KEYS.pendingOperation);
}
