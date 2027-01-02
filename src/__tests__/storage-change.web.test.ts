import { onStorageChange } from '@/lib/storageChange.web';
import { STORAGE_KEYS } from '@/lib/storageKeys';

type Listener = (event: { key: string | null }) => void;

const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
let listeners: Map<Listener, string>;

beforeEach(() => {
  listeners = new Map();
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      addEventListener: (type: string, listener: Listener) => listeners.set(listener, type),
      removeEventListener: (_type: string, listener: Listener) => listeners.delete(listener),
    },
  });
});

afterEach(() => {
  if (original) Object.defineProperty(globalThis, 'window', original);
});

test('только свой ключ и полная очистка, до отписки', () => {
  const changed = jest.fn();
  const stop = onStorageChange(STORAGE_KEYS.token, changed);
  const fire = (key: string | null) => listeners.forEach((_type, listener) => listener({ key }));
  expect([...listeners.values()]).toEqual(['storage']);
  fire(STORAGE_KEYS.theme);
  expect(changed).not.toHaveBeenCalled();
  fire(STORAGE_KEYS.token);
  expect(changed).toHaveBeenCalledTimes(1);
  fire(null);
  expect(changed).toHaveBeenCalledTimes(2);
  stop();
  fire(null);
  expect(changed).toHaveBeenCalledTimes(2);
});
