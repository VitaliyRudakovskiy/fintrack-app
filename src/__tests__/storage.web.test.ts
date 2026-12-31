import * as storage from '@/lib/storage.web';
import { STORAGE_KEYS, type KeyValueStorage } from '@/lib/storageKeys';

const SECRET = 'SECRET-SENTINEL';
const CONSOLE_METHODS = ['log', 'info', 'warn', 'error', 'debug'] as const;

const { getItem, setItem, removeItem }: KeyValueStorage = storage;

const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

let consoleSpies: jest.SpyInstance[];

function defineLocalStorage(descriptor: PropertyDescriptor) {
  Object.defineProperty(globalThis, 'localStorage', { ...descriptor, configurable: true });
}

function fail(): never {
  throw new Error(SECRET);
}

beforeEach(() => {
  const entries = new Map<string, string>();
  defineLocalStorage({
    value: {
      getItem: (key: string) => entries.get(key) ?? null,
      setItem: (key: string, value: string) => void entries.set(key, value),
      removeItem: (key: string) => void entries.delete(key),
    },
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

afterAll(() => {
  Reflect.deleteProperty(globalThis, 'localStorage');
  if (originalLocalStorage) {
    Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
  }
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

it.each<[name: string, descriptor: PropertyDescriptor]>([
  ['методы бросают', { value: { getItem: fail, setItem: fail, removeItem: fail } }],
  ['доступ к localStorage бросает', { get: fail }],
  ['localStorage нет', { value: undefined }],
])('сообщает о недоступном хранилище без исключения: %s', async (_name, descriptor) => {
  defineLocalStorage(descriptor);

  expect(await getItem(STORAGE_KEYS.token)).toEqual({ ok: false });
  expect(await setItem(STORAGE_KEYS.token, SECRET)).toBe(false);
  expect(await removeItem(STORAGE_KEYS.token)).toBe(false);
});
