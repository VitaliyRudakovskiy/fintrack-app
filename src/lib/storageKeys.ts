export const STORAGE_KEYS = {
  token: 'fintrack.token',
  theme: 'fintrack.theme',
  /** Прежнее общее место: записи отсюда переезжают в место своего профиля. */
  pendingOperation: 'fintrack.pendingOperation',
} as const;

type FixedKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];

export type StorageKey = FixedKey | `${typeof STORAGE_KEYS.pendingOperation}.${number}`;

/** У каждого профиля своё место: на одном устройстве входят оба. */
export function pendingOperationKey(profileId: number): StorageKey {
  return `${STORAGE_KEYS.pendingOperation}.${profileId}`;
}

/** `ok: false` — хранилище недоступно; `value: null` — ключа нет. */
export type ReadResult = { ok: true; value: string | null } | { ok: false };

/** Функции не бросают и не отклоняют промис. */
export type KeyValueStorage = {
  getItem(key: StorageKey): Promise<ReadResult>;
  /** false — не сохранено. */
  setItem(key: StorageKey, value: string): Promise<boolean>;
  /** false — не удалено; отсутствие ключа считается успехом. */
  removeItem(key: StorageKey): Promise<boolean>;
};
