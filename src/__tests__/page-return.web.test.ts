import { onPageReturn } from '@/lib/pageReturn.web';

const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
let listeners: Set<(event: { persisted: boolean }) => void>;

beforeEach(() => {
  listeners = new Set();
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      addEventListener: (_type: 'pageshow', listener: (event: { persisted: boolean }) => void) =>
        listeners.add(listener),
      removeEventListener: (_type: 'pageshow', listener: (event: { persisted: boolean }) => void) =>
        listeners.delete(listener),
    },
  });
});

afterEach(() => {
  if (original) Object.defineProperty(globalThis, 'window', original);
});

test('только страница из памяти браузера, до отписки', () => {
  const returned = jest.fn();
  const stop = onPageReturn(returned);
  const fire = (persisted: boolean) => listeners.forEach((listener) => listener({ persisted }));
  fire(false);
  expect(returned).not.toHaveBeenCalled();
  fire(true);
  expect(returned).toHaveBeenCalledTimes(1);
  stop();
  fire(true);
  expect(returned).toHaveBeenCalledTimes(1);
});
