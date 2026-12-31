export const STORAGE_KEYS = {
  token: 'fintrack.token',
  theme: 'fintrack.theme',
  pendingOperation: 'fintrack.pendingOperation',
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];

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
