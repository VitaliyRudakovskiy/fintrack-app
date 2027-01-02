import { router } from 'expo-router';
import { act } from 'react';

import { getMe } from '@/api/auth';
import { sendMoneyOperation } from '@/api/money';
import { resetMoneyState } from '@/api/useMoneyMutation';
import { PendingOperationGate } from '@/components/operation/PendingOperationGate';
import { pendingOperationKey } from '@/lib/storageKeys';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

const mockStored = new Map<string, string>();
const mockRead = jest.fn();
let mockPath = '/';
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  usePathname: () => mockPath,
}));
jest.mock('@/lib/storage', () => ({
  // Тема хранится там же, её чтение здесь не считается.
  getItem: async (key: string) =>
    key === 'fintrack.theme' ? { ok: true, value: null } : mockRead(key),
  setItem: async (key: string, value: string) => Boolean(mockStored.set(key, value)),
  removeItem: async (key: string) => mockStored.delete(key) || true,
}));
let mockReturn: () => void;
jest.mock('@/lib/pageReturn', () => ({
  onPageReturn: (listener: () => void) => {
    mockReturn = listener;
    return () => {};
  },
}));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('@/api/auth', () => ({ getMe: jest.fn() }));
jest.mock('@/api/money', () => ({ sendMoneyOperation: jest.fn() }));
jest.mock('@/api/invalidate', () => ({ invalidateAfter: jest.fn(async () => {}) }));

const NOW = new Date('2026-12-30T10:00:00Z').getTime();
const HOUR = 60 * 60 * 1000;
const spend = { amount_cents: 500, category_id: 2, date: '2026-12-29', note: 'Обед' };
const expense = {
  kind: 'transaction',
  key: 'aaaaaaaa-0000-4000-8000-000000000001',
  profileId: 1,
  createdAt: NOW,
  body: { ...spend, type: 'expense' } as object,
};
const loadMe = jest.mocked(getMe);

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  resetMoneyState();
  mockStored.clear();
  mockPath = '/';
  jest.mocked(router.push).mockClear();
  jest.mocked(sendMoneyOperation).mockClear();
  loadMe.mockReset().mockResolvedValue({ id: 1, balance_cents: 100 } as never);
  mockRead
    .mockReset()
    .mockImplementation(async (key) => ({ ok: true, value: mockStored.get(key) ?? null }));
});

afterEach(() => {
  expect(sendMoneyOperation).not.toHaveBeenCalled();
  jest.useRealTimers();
});

const put = (operation: typeof expense) =>
  mockStored.set(pendingOperationKey(operation.profileId), JSON.stringify(operation));
const opened = () => jest.mocked(router.push).mock.calls;
const FORM = [['/operation/new']];
const DEPOSIT = [['/deposit']];
const OPENING = [['/opening-balance']];
const deposit = { ...expense, kind: 'savingsDeposit', body: { amount_cents: 500 } };
const opening = { ...deposit, kind: 'openingBalance' };

test.each<[string, Partial<typeof expense>, unknown[]]>([
  ['расход', {}, FORM],
  ['трата из копилки', { kind: 'savingsSpend', body: spend }, FORM],
  ['старше 47 часов', { createdAt: NOW - 48 * HOUR }, FORM],
  ['из будущего', { createdAt: NOW + HOUR }, FORM],
  ['пополнение копилки', { kind: 'savingsDeposit', body: deposit.body }, DEPOSIT],
  ['пополнение цели', { kind: 'goalDeposit', goalId: 7, body: deposit.body } as object, DEPOSIT],
  ['начальный остаток', { kind: 'openingBalance', body: deposit.body }, OPENING],
  ['чужая', { profileId: 2 }, []],
  ['чужая устаревшая', { profileId: 2, createdAt: NOW - 48 * HOUR }, []],
])('%s: запись не тронута', async (_name, fields, expected) => {
  put({ ...expense, ...fields });
  const before = [...mockStored];
  await renderScreen(<PendingOperationGate />);
  expect(opened()).toEqual(expected);
  expect([...mockStored]).toEqual(before);
});

test('записи нет, она повреждена или хранилище недоступно: ничего', async () => {
  const empty = await renderScreen(<PendingOperationGate />);
  await empty.rerender(null);
  mockStored.set(pendingOperationKey(1), '{');
  const damaged = await renderScreen(<PendingOperationGate />);
  await damaged.rerender(null);
  put(expense);
  mockRead.mockResolvedValue({ ok: false });
  await renderScreen(<PendingOperationGate />);
  expect(opened()).toEqual([]);
});

test.each([
  ['/operation/new', expense],
  ['/deposit', deposit],
])('открыт %s: второй экран не открывается, и после ухода тоже', async (path, operation) => {
  put(operation);
  mockPath = path;
  const { rerender } = await renderScreen(<PendingOperationGate />);
  mockPath = '/';
  await rerender(<PendingOperationGate />);
  await wait(0);
  expect(opened()).toEqual([]);
});

test.each(['/goals/new', '/goals/7/edit', '/categories/new', '/categories/3'])(
  'начат ввод в %s: форма открывается после ухода, один раз',
  async (path) => {
    put(expense);
    mockPath = path;
    const { rerender } = await renderScreen(<PendingOperationGate />);
    const go = async (next: string) => {
      mockPath = next;
      await rerender(<PendingOperationGate />);
      await wait(0);
    };
    expect(opened()).toEqual([]);
    await go('/');
    expect(opened()).toEqual(FORM);
    await go(path);
    await go('/');
    expect(opened()).toEqual(FORM);
  },
);

test.each<[string, typeof expense, string, unknown[]]>([
  ['пополнение', deposit, '/operation/new', DEPOSIT],
  ['расход', expense, '/deposit', FORM],
  ['остаток', opening, '/deposit', OPENING],
  ['расход под остатком', expense, '/opening-balance', FORM],
])('открыта форма другого вида (%s): своя открывается после ухода', async (...args) => {
  const [, operation, path, expected] = args;
  put(operation);
  mockPath = path;
  const { rerender } = await renderScreen(<PendingOperationGate />);
  expect(opened()).toEqual([]);
  for (const next of ['/', path, '/']) {
    mockPath = next;
    await rerender(<PendingOperationGate />);
    await wait(0);
  }
  expect(opened()).toEqual(expected);
});

test.each([
  ['/deposit', deposit],
  ['/opening-balance', opening],
])(
  'операцию показала её форма %s: после ухода второй раз не открывается',
  async (own, operation) => {
    put(operation);
    mockPath = '/operation/new';
    const { rerender } = await renderScreen(<PendingOperationGate />);
    for (const next of [own, '/']) {
      mockPath = next;
      await rerender(<PendingOperationGate />);
      await wait(0);
    }
    expect(opened()).toEqual([]);
  },
);

test('на форму ушли, пока читалось хранилище: ждёт возврата; завершённую операцию не открывает', async () => {
  put(expense);
  const reading = deferred<{ ok: true; value: string }>();
  mockRead.mockReturnValueOnce(reading.promise);
  const { rerender } = await renderScreen(<PendingOperationGate />);
  mockPath = '/goals/new';
  await rerender(<PendingOperationGate />);
  await act(async () => reading.resolve({ ok: true, value: JSON.stringify(expense) }));
  await wait(0);
  expect(opened()).toEqual([]);
  mockStored.clear();
  mockPath = '/';
  await rerender(<PendingOperationGate />);
  await wait(0);
  expect(opened()).toEqual([]);
});

test.each(['/categories', '/categories/presets', '/goals/7'])(
  'просмотр %s не ждёт',
  async (path) => {
    put(expense);
    mockPath = path;
    await renderScreen(<PendingOperationGate />);
    expect(opened()).toEqual(FORM);
  },
);

test('профиль не загрузился: ждёт, хранилище не читает', async () => {
  put(expense);
  const me = deferred<never>();
  loadMe.mockReturnValue(me.promise);
  await renderScreen(<PendingOperationGate />);
  expect(mockRead).not.toHaveBeenCalled();
  await act(async () => me.resolve({ id: 1, balance_cents: 100 } as never));
  await wait(0);
  expect(opened()).toEqual(FORM);
});

test('перерисовка и новые данные профиля второй экран не открывают', async () => {
  put(expense);
  const { rerender, client } = await renderScreen(<PendingOperationGate />);
  await rerender(<PendingOperationGate />);
  loadMe.mockResolvedValue({ id: 1, balance_cents: 999 } as never);
  await act(async () => void client.invalidateQueries());
  await wait(0);
  expect(opened()).toEqual(FORM);
});

test('вышли, пока читалось хранилище: экран не открывается', async () => {
  put(expense);
  const reading = deferred<{ ok: true; value: string }>();
  mockRead.mockReturnValueOnce(reading.promise);
  const { rerender } = await renderScreen(<PendingOperationGate />);
  await rerender(null);
  await act(async () => reading.resolve({ ok: true, value: JSON.stringify(expense) }));
  await wait(0);
  expect(opened()).toEqual([]);
});

describe('браузер вернул прежнюю страницу', () => {
  const comeBack = async () => {
    await act(async () => mockReturn());
    await wait(0);
  };

  test('операцию записала другая страница: форма открывается', async () => {
    await renderScreen(<PendingOperationGate />);
    put(expense);
    await wait(60_000);
    expect(opened()).toEqual([]);
    await comeBack();
    expect(opened()).toEqual(FORM);
  });

  test('записи нет: ничего', async () => {
    await renderScreen(<PendingOperationGate />);
    await comeBack();
    expect(opened()).toEqual([]);
  });

  test('открыта форма без черновика: ждёт ухода', async () => {
    mockPath = '/goals/new';
    const { rerender } = await renderScreen(<PendingOperationGate />);
    put(expense);
    await comeBack();
    expect(opened()).toEqual([]);
    mockPath = '/savings';
    await rerender(<PendingOperationGate />);
    await wait(0);
    expect(opened()).toEqual(FORM);
  });
});
