import type { StorageKey } from './storageKeys';

/** Ключ изменила другая вкладка: о своих изменениях браузер странице не сообщает. */
export function onStorageChange(key: StorageKey, listener: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    // null: хранилище очистили целиком.
    if (event.key === key || event.key === null) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}
