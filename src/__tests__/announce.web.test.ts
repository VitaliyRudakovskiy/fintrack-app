type Region = { id: string; style: object; textContent: string; setAttribute: jest.Mock };

const original = Object.getOwnPropertyDescriptor(globalThis, 'document');
const withDocument = (value: unknown) =>
  Object.defineProperty(globalThis, 'document', { configurable: true, value });
let regions: Region[];

function load(): typeof import('@/lib/announce.web') {
  let module!: typeof import('@/lib/announce.web');
  jest.isolateModules(() => {
    module = jest.requireActual('@/lib/announce.web');
  });
  return module;
}

beforeEach(() => {
  jest.useFakeTimers();
  regions = [];
  withDocument({
    createElement: () => ({ id: '', style: {}, textContent: '', setAttribute: jest.fn() }),
    body: { appendChild: (node: Region) => regions.push(node) },
  });
});

afterEach(() => {
  jest.useRealTimers();
  if (original) Object.defineProperty(globalThis, 'document', original);
  else Reflect.deleteProperty(globalThis, 'document');
});

test('область одна и появляется до первого сообщения', () => {
  const { announce } = load();
  expect(regions).toHaveLength(1);
  expect(regions[0].setAttribute.mock.calls).toEqual([['aria-live', 'polite']]);
  expect(regions[0].textContent).toBe('');
  announce('Операция удалена');
  jest.runAllTimers();
  announce('Категория удалена');
  jest.runAllTimers();
  expect(regions).toHaveLength(1);
  expect(regions[0].textContent).toBe('Категория удалена');
});

test('повтор того же текста проходит через пустую область', () => {
  const { announce } = load();
  announce('5 рублей');
  jest.runAllTimers();
  announce('5 рублей');
  expect(regions[0].textContent).toBe('');
  jest.runAllTimers();
  expect(regions[0].textContent).toBe('5 рублей');
});

test('сообщение ждёт закрытия панели, новое заменяет ждущее', () => {
  const { AFTER_CLOSE_MS, announce } = load();
  announce('Операция удалена', AFTER_CLOSE_MS);
  jest.advanceTimersByTime(AFTER_CLOSE_MS - 1);
  expect(regions[0].textContent).toBe('');
  announce('Категория удалена', AFTER_CLOSE_MS);
  jest.advanceTimersByTime(1);
  expect(regions[0].textContent).toBe('');
  jest.runAllTimers();
  expect(regions[0].textContent).toBe('Категория удалена');
});

test('без документа, при сборке страниц, ничего не ломается', () => {
  withDocument(undefined);
  expect(() => load().announce('Остаток внесён')).not.toThrow();
});
