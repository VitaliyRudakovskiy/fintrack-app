import type { KeyValueStorage } from './storageKeys';

// Браузер может запретить хранилище целиком: тогда бросает уже обращение к localStorage.

export const getItem: KeyValueStorage['getItem'] = async (key) => {
  try {
    return { ok: true, value: localStorage.getItem(key) };
  } catch {
    return { ok: false };
  }
};

export const setItem: KeyValueStorage['setItem'] = async (key, value) => {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
};

export const removeItem: KeyValueStorage['removeItem'] = async (key) => {
  try {
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
};
