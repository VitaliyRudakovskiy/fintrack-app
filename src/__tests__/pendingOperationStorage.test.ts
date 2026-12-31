import * as SecureStore from 'expo-secure-store';

import { readPendingOperation, type PendingOperation } from '@/lib/pendingOperationStorage';
import { STORAGE_KEYS } from '@/lib/storageKeys';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

const SECRET = 'SECRET-SENTINEL';
const CONSOLE_METHODS = ['log', 'info', 'warn', 'error', 'debug'] as const;
const KEY = STORAGE_KEYS.pendingOperation;

const secureStore = jest.mocked(SecureStore);

let entries: Map<string, string>;
let consoleSpies: jest.SpyInstance[];

beforeEach(() => {
  entries = new Map();
  secureStore.getItemAsync.mockReset();
  secureStore.deleteItemAsync.mockReset();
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
  expect(await readPendingOperation()).toEqual({ status: 'damaged' });
  expect(entries.has(KEY)).toBe(false);
  expect(await readPendingOperation()).toEqual({ status: 'empty' });
}

it('ключа нет', async () => {
  expect(await readPendingOperation()).toEqual({ status: 'empty' });
  expect(secureStore.deleteItemAsync).not.toHaveBeenCalled();
});

it('чтение бросило', async () => {
  entries.set(KEY, JSON.stringify(transaction));
  secureStore.getItemAsync.mockRejectedValue(new Error(SECRET));
  expect(await readPendingOperation()).toEqual({ status: 'unavailable' });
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

    const result = await readPendingOperation();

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
  expect(await readPendingOperation()).toEqual({ status: 'damaged' });
  expect(entries.get(KEY)).toBe(SECRET);
});
