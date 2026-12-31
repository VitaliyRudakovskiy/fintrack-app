import * as SecureStore from 'expo-secure-store';

import type { KeyValueStorage } from './storageKeys';

export const getItem: KeyValueStorage['getItem'] = async (key) => {
  try {
    return { ok: true, value: await SecureStore.getItemAsync(key) };
  } catch {
    return { ok: false };
  }
};

export const setItem: KeyValueStorage['setItem'] = async (key, value) => {
  try {
    await SecureStore.setItemAsync(key, value);
    return true;
  } catch {
    return false;
  }
};

export const removeItem: KeyValueStorage['removeItem'] = async (key) => {
  try {
    await SecureStore.deleteItemAsync(key);
    return true;
  } catch {
    return false;
  }
};
