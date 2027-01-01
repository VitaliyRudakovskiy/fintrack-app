import * as SecureStore from 'expo-secure-store';

import {
  readPendingOperation,
  removePendingOperation,
  type PendingOperation,
} from '@/lib/pendingOperationStorage';
import { pendingOperationKey, STORAGE_KEYS } from '@/lib/storageKeys';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

const SECRET = 'SECRET-SENTINEL';
const CONSOLE_METHODS = ['log', 'info', 'warn', 'error', 'debug'] as const;
const KEY = pendingOperationKey(1);
const KEY2 = pendingOperationKey(2);
const COMMON = STORAGE_KEYS.pendingOperation;

const secureStore = jest.mocked(SecureStore);

let entries: Map<string, string>;
let consoleSpies: jest.SpyInstance[];

beforeEach(() => {
  entries = new Map();
  secureStore.getItemAsync.mockReset();
  secureStore.deleteItemAsync.mockReset();
  secureStore.setItemAsync.mockReset().mockImplementation(async (key, value) => {
    entries.set(key, value);
  });
  secureStore.getItemAsync.mockImplementation(async (key) => entries.get(key) ?? null);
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

const base = {
  key: '3f2504e0-4f89-41d3-9a0c-0305e82c3301',
  profileId: 1,
  createdAt: 1798718400000,
};

const transaction = {
  ...base,
  kind: 'transaction',
  body: {
    amount_cents: 4270,
    type: 'expense',
    category_id: 3,
    date: '2026-12-30',
    note: SECRET,
  },
} satisfies PendingOperation;

const savingsDeposit = {
  ...base,
  kind: 'savingsDeposit',
  body: { amount_cents: 4270, note: SECRET },
} satisfies PendingOperation;

const savingsSpend = {
  ...base,
  kind: 'savingsSpend',
  body: { amount_cents: 4270, category_id: 3, date: '2026-12-30', note: SECRET },
} satisfies PendingOperation;

const goalDeposit = {
  ...base,
  kind: 'goalDeposit',
  goalId: 7,
  body: { amount_cents: 4270, note: SECRET },
} satisfies PendingOperation;

const openingBalance = {
  ...base,
  kind: 'openingBalance',
  body: { amount_cents: 4270, note: SECRET },
} satisfies PendingOperation;

function without(source: object, field: string) {
  return Object.fromEntries(Object.entries(source).filter(([name]) => name !== field));
}

function withBody(operation: { body: object }, changes: object) {
  return { ...operation, body: { ...operation.body, ...changes } };
}

async function expectDamaged(raw: string) {
  entries.set(KEY, raw);
  expect(await readPendingOperation(1)).toEqual({ status: 'damaged' });
  expect(entries.has(KEY)).toBe(false);
  expect(await readPendingOperation(1)).toEqual({ status: 'empty' });
}

it('ключа нет', async () => {
  expect(await readPendingOperation(1)).toEqual({ status: 'empty' });
  expect(secureStore.deleteItemAsync).not.toHaveBeenCalled();
});

it('чтение бросило', async () => {
  entries.set(KEY, JSON.stringify(transaction));
  secureStore.getItemAsync.mockRejectedValue(new Error(SECRET));
  expect(await readPendingOperation(1)).toEqual({ status: 'unavailable' });
  expect(secureStore.deleteItemAsync).not.toHaveBeenCalled();
});

describe('верная запись', () => {
  it.each<[name: string, operation: object]>([
    ['transaction, расход', transaction],
    ['transaction, доход', withBody(transaction, { type: 'income' })],
    ['savingsDeposit', savingsDeposit],
    ['savingsSpend', savingsSpend],
    ['goalDeposit', goalDeposit],
    ['openingBalance', openingBalance],
    ['без note', { ...transaction, body: without(transaction.body, 'note') }],
    ['пустой note', withBody(transaction, { note: '' })],
    ['лишнее поле в корне', { ...transaction, extra: 'x' }],
    ['лишнее поле в body', withBody(transaction, { extra: [1, null] })],
    ['UUID в верхнем регистре', { ...transaction, key: base.key.toUpperCase() }],
    ['29 февраля високосного года', withBody(transaction, { date: '2028-02-29' })],
  ])('%s', async (_name, operation) => {
    const raw = JSON.stringify(operation);
    entries.set(KEY, raw);

    const result = await readPendingOperation(1);

    expect(result).toEqual({ status: 'ok', operation });
    // Порядок полей тоже важен: повтор уходит с тем же телом.
    expect(JSON.stringify(result.status === 'ok' && result.operation)).toBe(raw);
    expect(entries.get(KEY)).toBe(raw);
    expect(secureStore.deleteItemAsync).not.toHaveBeenCalled();
  });
});

describe('повреждённая запись удаляется', () => {
  it.each(['', '{', 'null', '[]', '5', `{"note":"${SECRET}`])('текст %j', expectDamaged);

  it.each<[name: string, operation: object]>([
    ['kind неизвестен', { ...transaction, kind: 'transfer' }],
    ['kind нет', without(transaction, 'kind')],
    ['key не UUID', { ...transaction, key: 'abc' }],
    ['key с лишними символами', { ...transaction, key: `${base.key}0` }],
    ['key число', { ...transaction, key: 5 }],
    ['key нет', without(transaction, 'key')],
    ['profileId 0', { ...transaction, profileId: 0 }],
    ['profileId строка', { ...transaction, profileId: '1' }],
    ['profileId дробный', { ...transaction, profileId: 1.5 }],
    ['profileId больше безопасного целого', { ...transaction, profileId: 2 ** 53 }],
    ['createdAt ISO-строка', { ...transaction, createdAt: '2026-12-31T12:00:00Z' }],
    ['createdAt отрицательный', { ...transaction, createdAt: -1 }],
    ['createdAt нет', without(transaction, 'createdAt')],
    ['body нет', without(transaction, 'body')],
    ['body null', { ...transaction, body: null }],
    ['body массив', { ...transaction, body: [] }],
    ['category_id 0', withBody(transaction, { category_id: 0 })],
    ['category_id нет', { ...savingsSpend, body: without(savingsSpend.body, 'category_id') }],
    ['type неизвестен', withBody(transaction, { type: 'transfer' })],
    ['type нет', { ...transaction, body: without(transaction.body, 'type') }],
    ['date нет', { ...savingsSpend, body: without(savingsSpend.body, 'date') }],
    ['goalId нет', without(goalDeposit, 'goalId')],
    ['goalId 0', { ...goalDeposit, goalId: 0 }],
    ['goalId строка', { ...goalDeposit, goalId: '7' }],
  ])('%s', (_name, operation) => expectDamaged(JSON.stringify(operation)));

  describe.each([transaction, savingsDeposit, savingsSpend, goalDeposit, openingBalance])(
    '$kind',
    (operation) => {
      it.each([0, -5, 42.7, '4270', null])('amount_cents %j', (amount_cents) =>
        expectDamaged(JSON.stringify(withBody(operation, { amount_cents }))),
      );

      it.each([5, null])('note %j', (note) =>
        expectDamaged(JSON.stringify(withBody(operation, { note }))),
      );
    },
  );

  describe.each([transaction, savingsSpend])('$kind', (operation) => {
    it.each([
      '2026-02-30',
      '31.12.2026',
      '2026-02-29',
      '2026-00-10',
      '2026-13-01',
      '2026-12-00',
      '2026-12-30T00:00:00Z',
      20261230,
    ])('date %j', (date) => expectDamaged(JSON.stringify(withBody(operation, { date }))));
  });
});

it('удаление повреждённой записи не удалось', async () => {
  entries.set(KEY, SECRET);
  secureStore.deleteItemAsync.mockRejectedValue(new Error(SECRET));
  expect(await readPendingOperation(1)).toEqual({ status: 'damaged' });
  expect(entries.get(KEY)).toBe(SECRET);
});

describe('перенос из прежнего общего места', () => {
  const raw = JSON.stringify(transaction);
  const ok = { status: 'ok', operation: transaction };
  const fail = () => Promise.reject(new Error(SECRET));

  it('сначала записана новая, потом удалена старая; второй раз не переносится', async () => {
    entries.set(COMMON, raw);
    secureStore.deleteItemAsync.mockImplementationOnce(async (key) => {
      expect([key, entries.get(KEY)]).toEqual([COMMON, raw]);
      entries.delete(key);
    });
    expect(await readPendingOperation(1)).toEqual(ok);
    expect(await readPendingOperation(1)).toEqual(ok);
    expect([...entries]).toEqual([[KEY, raw]]);
    expect(secureStore.setItemAsync).toHaveBeenCalledTimes(1);
  });

  it('одновременные чтения переносят один раз', async () => {
    entries.set(COMMON, raw);
    const reads = [readPendingOperation(1), readPendingOperation(1)];
    expect(await Promise.all(reads)).toEqual([ok, ok]);
    expect(secureStore.setItemAsync).toHaveBeenCalledTimes(1);
  });

  it('чужая запись ждёт хозяина и своей не мешает', async () => {
    entries.set(COMMON, raw);
    const own = JSON.stringify({ ...savingsSpend, profileId: 2 });
    expect(await readPendingOperation(2)).toEqual({ status: 'empty' });
    entries.set(KEY2, own);
    expect(await readPendingOperation(2)).toMatchObject({ operation: { profileId: 2 } });
    expect(await removePendingOperation(2)).toBe(true);
    expect([...entries]).toEqual([[COMMON, raw]]);
    expect(await readPendingOperation(1)).toEqual(ok);
  });

  it('повреждённая общая запись удаляется, своя читается', async () => {
    entries.set(COMMON, '{');
    entries.set(KEY, raw);
    expect(await readPendingOperation(1)).toEqual(ok);
    expect([...entries]).toEqual([[KEY, raw]]);
  });

  it('повреждённую свою запись заменяет общая', async () => {
    entries.set(COMMON, raw);
    entries.set(KEY, '{');
    expect(await readPendingOperation(1)).toEqual(ok);
    expect([...entries]).toEqual([[KEY, raw]]);
  });

  it('в своём месте другая операция: сначала она, потом общая', async () => {
    const other = { ...savingsSpend, key: '11111111-1111-4111-8111-111111111111' };
    entries.set(COMMON, raw);
    entries.set(KEY, JSON.stringify(other));
    expect(await readPendingOperation(1)).toEqual({ status: 'ok', operation: other });
    expect(entries.get(COMMON)).toBe(raw);
    expect(await removePendingOperation(1, other.key)).toBe(true);
    expect(await readPendingOperation(1)).toEqual(ok);
  });

  describe('сбой хранилища', () => {
    beforeEach(() => entries.set(COMMON, raw));
    afterEach(async () => {
      // Сбой прошёл: запись на месте.
      expect(await readPendingOperation(1)).toEqual(ok);
      expect([...entries]).toEqual([[KEY, raw]]);
    });

    it('чтение общего места', async () => {
      secureStore.getItemAsync.mockImplementationOnce(fail);
      expect(await readPendingOperation(1)).toEqual({ status: 'unavailable' });
    });

    it('чтение своего места', async () => {
      secureStore.getItemAsync.mockImplementationOnce(async () => raw).mockImplementationOnce(fail);
      expect(await readPendingOperation(1)).toEqual({ status: 'unavailable' });
      expect(secureStore.setItemAsync).not.toHaveBeenCalled();
    });

    it('запись в своё место', async () => {
      secureStore.setItemAsync.mockImplementationOnce(fail);
      expect(await readPendingOperation(1)).toEqual({ status: 'unavailable' });
      expect([...entries]).toEqual([[COMMON, raw]]);
    });

    it('удаление из общего места', async () => {
      secureStore.deleteItemAsync.mockImplementationOnce(fail);
      expect(await readPendingOperation(1)).toEqual(ok);
      expect([...entries.keys()]).toEqual([COMMON, KEY]);
    });
  });
});

describe('удаление', () => {
  const raw = JSON.stringify(transaction);

  it('убирает операцию из обоих мест, другую операцию оставляет', async () => {
    entries.set(COMMON, raw);
    entries.set(KEY, raw);
    expect(await removePendingOperation(1, '11111111-1111-4111-8111-111111111111')).toBe(true);
    expect(entries.size).toBe(2);
    expect(await removePendingOperation(1, base.key)).toBe(true);
    expect(entries.size).toBe(0);
  });

  it('из общего места не удалилась: своя остаётся, чтобы попробовать ещё раз', async () => {
    entries.set(COMMON, raw);
    entries.set(KEY, raw);
    secureStore.deleteItemAsync.mockRejectedValueOnce(new Error(SECRET));
    expect(await removePendingOperation(1)).toBe(false);
    expect(entries.size).toBe(2);
  });

  it('хранилище не читается', async () => {
    entries.set(KEY, raw);
    secureStore.getItemAsync.mockRejectedValueOnce(new Error(SECRET));
    expect(await removePendingOperation(1)).toBe(false);
  });

  it('ждёт начатый перенос: удалённое не возвращается', async () => {
    entries.set(COMMON, raw);
    const moving = readPendingOperation(1);
    expect(await removePendingOperation(1)).toBe(true);
    await moving;
    expect(entries.size).toBe(0);
  });
});
