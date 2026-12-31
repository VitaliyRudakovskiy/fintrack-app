import * as SecureStore from 'expo-secure-store';

import * as storage from '@/lib/storage';
import { STORAGE_KEYS, type KeyValueStorage } from '@/lib/storageKeys';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

const SECRET = 'SECRET-SENTINEL';
const CONSOLE_METHODS = ['log', 'info', 'warn', 'error', 'debug'] as const;

const secureStore = jest.mocked(SecureStore);
const { getItem, setItem, removeItem }: KeyValueStorage = storage;

let entries: Map<string, string>;
let consoleSpies: jest.SpyInstance[];

beforeEach(() => {
  entries = new Map();
  secureStore.getItemAsync.mockImplementation(async (key) => entries.get(key) ?? null);
  secureStore.setItemAsync.mockImplementation(async (key, value) => {
    entries.set(key, value);
  });
  secureStore.deleteItemAsync.mockImplementation(async (key) => {
    entries.delete(key);
  });
  consoleSpies = CONSOLE_METHODS.map((method) =>
    jest.spyOn(console, method).mockImplementation(() => {}),
  );
});

afterEach(() => {
  const calls = consoleSpies.flatMap((spy) => spy.mock.calls);
  jest.restoreAllMocks();
  expect(calls).toEqual([]);
});

describe.each(Object.values(STORAGE_KEYS))('%s', (key) => {
  it('читает записанное, а после удаления возвращает null', async () => {
    expect(await getItem(key)).toEqual({ ok: true, value: null });
    expect(await setItem(key, SECRET)).toBe(true);
    expect(await getItem(key)).toEqual({ ok: true, value: SECRET });
    expect(await removeItem(key)).toBe(true);
    expect(await getItem(key)).toEqual({ ok: true, value: null });
  });
});

it('не путает пустую строку с отсутствием ключа', async () => {
  expect(await setItem(STORAGE_KEYS.token, '')).toBe(true);
  expect(await getItem(STORAGE_KEYS.token)).toEqual({ ok: true, value: '' });
});

it('хранит ключи независимо', async () => {
  await setItem(STORAGE_KEYS.token, SECRET);
  await setItem(STORAGE_KEYS.theme, 'dark');
  await removeItem(STORAGE_KEYS.theme);
  expect(await getItem(STORAGE_KEYS.token)).toEqual({ ok: true, value: SECRET });
});

it('считает удаление отсутствующего ключа успешным', async () => {
  expect(await removeItem(STORAGE_KEYS.token)).toBe(true);
});

it('сообщает о недоступном хранилище без исключения', async () => {
  secureStore.getItemAsync.mockRejectedValue(new Error(SECRET));
  secureStore.setItemAsync.mockRejectedValue(new Error(SECRET));
  secureStore.deleteItemAsync.mockRejectedValue(new Error(SECRET));

  expect(await getItem(STORAGE_KEYS.token)).toEqual({ ok: false });
  expect(await setItem(STORAGE_KEYS.token, SECRET)).toBe(false);
  expect(await removeItem(STORAGE_KEYS.token)).toBe(false);
});
