import type { StorageKey } from './storageKeys';

/** Вторая вкладка с тем же хранилищем бывает только в вебе. */
export function onStorageChange(_key: StorageKey, _listener: () => void): () => void {
  return () => {};
}
