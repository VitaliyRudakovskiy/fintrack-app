import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import {
  CLOCK_SKEW_MS,
  isExpired,
  MAX_AGE_MS,
  savePendingOperation,
  type MoneyInput,
  type MoneyKind,
} from '@/lib/pendingOperation';
import { readPendingOperation, removePendingOperation } from '@/lib/pendingOperationStorage';
import { pendingOperationKey } from '@/lib/storageKeys';

jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

const HOUR = 60 * 60 * 1000;
const NOW = 1798718400000;
const UUID = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const SECRET = 'SECRET-SENTINEL';
const KEY = pendingOperationKey(1);
const CONSOLE_METHODS = ['log', 'info', 'warn', 'error', 'debug'] as const;

const secureStore = jest.mocked(SecureStore);
const randomUUID = jest.mocked(Crypto.randomUUID);

let entries: Map<string, string>;
let consoleSpies: jest.SpyInstance[];

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  entries = new Map();
  randomUUID.mockReset().mockReturnValue(UUID);
  secureStore.getItemAsync.mockReset().mockImplementation(async (key) => entries.get(key) ?? null);
  secureStore.setItemAsync.mockReset().mockImplementation(async (key, value) => {
    entries.set(key, value);
  });
  secureStore.deleteItemAsync.mockReset().mockImplementation(async (key) => {
    entries.delete(key);
  });
  consoleSpies = CONSOLE_METHODS.map((method) =>
    jest.spyOn(console, method).mockImplementation(() => {}),
  );
});

afterEach(() => {
  const calls = consoleSpies.flatMap((spy) => spy.mock.calls);
  jest.restoreAllMocks();
  jest.useRealTimers();
  expect(calls).toEqual([]);
});

describe('isExpired', () => {
  test('пределы: 47 часов и 5 минут', () => {
    expect(MAX_AGE_MS).toBe(47 * HOUR);
    expect(CLOCK_SKEW_MS).toBe(5 * 60 * 1000);
  });

  test.each([
    ['только что создана', NOW, false],
    ['ровно 47 часов', NOW - 47 * HOUR, false],
    ['47 часов и 1 мс', NOW - 47 * HOUR - 1, true],
    ['ровно 5 минут впереди', NOW + 5 * 60_000, false],
    ['5 минут и 1 мс впереди', NOW + 5 * 60_000 + 1, true],
  ])('%s', (_name, createdAt, expected) => {
    expect(isExpired(createdAt, NOW)).toBe(expected);
    expect(isExpired(createdAt)).toBe(expected);
  });
});

describe('savePendingOperation', () => {
  const dated = { amount_cents: 4270, category_id: 3, date: '2026-12-30', note: SECRET };

  test.each<[MoneyKind, MoneyInput<MoneyKind>]>([
    ['transaction', { body: { ...dated, type: 'expense' } }],
    ['savingsSpend', { body: dated }],
    ['savingsDeposit', { body: { amount_cents: 1 } }],
    [
      'goalDeposit',
      { goalId: 7, body: { amount_cents: 1, note: '' } } as MoneyInput<'goalDeposit'>,
    ],
    ['openingBalance', { body: { amount_cents: 1 } }],
  ])('%s: возвращает ровно то, что записано', async (kind, input) => {
    const result = await savePendingOperation(kind, 1, input);

    const operation = { ...input, kind, key: UUID, profileId: 1, createdAt: NOW };
    expect(result).toEqual({ ok: true, operation });
    expect(JSON.parse(entries.get(KEY) ?? '')).toEqual(operation);
    expect(JSON.stringify(result.ok && result.operation)).toBe(entries.get(KEY));
    expect(await readPendingOperation(1)).toEqual({ status: 'ok', operation });
  });

  test('undefined в теле пропадает и из записи, и из возвращённой операции', async () => {
    const result = await savePendingOperation('openingBalance', 1, {
      body: { amount_cents: 1, note: undefined },
    });
    expect(result.ok && Object.keys(result.operation.body)).toEqual(['amount_cents']);
  });

  test('изменение исходного объекта сохранённую операцию не меняет', async () => {
    const body = { amount_cents: 1 };
    const result = await savePendingOperation('openingBalance', 1, { body });
    body.amount_cents = 2;
    expect(result).toMatchObject({ operation: { body: { amount_cents: 1 } } });
  });

  test('каждый вызов берёт новый ключ', async () => {
    const other = '11111111-1111-4111-8111-111111111111';
    randomUUID.mockReturnValueOnce(UUID).mockReturnValueOnce(other);
    await savePendingOperation('openingBalance', 1, { body: { amount_cents: 1 } });
    const second = await savePendingOperation('openingBalance', 1, { body: { amount_cents: 1 } });
    expect(second).toMatchObject({ operation: { key: other } });
  });

  test('нет UUID: причина key, прежняя запись цела', async () => {
    entries.set(KEY, 'old');
    randomUUID.mockImplementation(() => {
      throw new TypeError(SECRET);
    });
    expect(await savePendingOperation('openingBalance', 1, { body: { amount_cents: 1 } })).toEqual({
      ok: false,
      reason: 'key',
    });
    expect(entries.get(KEY)).toBe('old');
  });

  const cyclic: Record<string, unknown> = { amount_cents: 1 };
  cyclic.self = cyclic;

  test.each<[string, object]>([
    ['ноль', { amount_cents: 0 }],
    ['дробная сумма', { amount_cents: 1.5 }],
    ['NaN', { amount_cents: NaN }],
    ['тело не переводится в JSON', cyclic],
  ])('%s: причина invalid, запись не создана', async (_name, body) => {
    const input = { body } as MoneyInput<'openingBalance'>;
    expect(await savePendingOperation('openingBalance', 1, input)).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(secureStore.setItemAsync).not.toHaveBeenCalled();
  });

  test('хранилище не записало: причина storage', async () => {
    secureStore.setItemAsync.mockRejectedValue(new Error(SECRET));
    expect(await savePendingOperation('openingBalance', 1, { body: { amount_cents: 1 } })).toEqual({
      ok: false,
      reason: 'storage',
    });
  });
});

test('removePendingOperation сообщает, удалена ли запись', async () => {
  entries.set(
    KEY,
    JSON.stringify({
      kind: 'openingBalance',
      key: UUID,
      profileId: 1,
      createdAt: NOW,
      body: { amount_cents: 1 },
    }),
  );
  secureStore.deleteItemAsync.mockRejectedValueOnce(new Error(SECRET));
  expect(await removePendingOperation(1)).toBe(false);
  expect(entries.has(KEY)).toBe(true);
  expect(await removePendingOperation(1)).toBe(true);
  expect(entries.has(KEY)).toBe(false);
});
