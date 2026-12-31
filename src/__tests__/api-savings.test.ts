import { createOpeningBalance } from '@/api/balances';
import * as client from '@/api/client';
import { ApiError, RequestAbortedError, setTokenGetter } from '@/api/client';
import {
  cancelSavingsDeposit,
  cancelSavingsSpend,
  depositSavings,
  getSavings,
  getSavingsDeposits,
  spendSavings,
} from '@/api/savings';

const HOST = 'http://host';
const API = `${HOST}/api/v1`;
const AUTH = { Authorization: 'Bearer token-1' };
const JSON_AUTH = { ...AUTH, 'Content-Type': 'application/json' };

const fetchMock = jest.fn<Promise<Response>, [url: string, init: RequestInit]>();
const realFetch = globalThis.fetch;
const realAddress = process.env.EXPO_PUBLIC_API_URL;

function respond(status: number, body?: unknown) {
  const text = body === undefined ? '' : JSON.stringify(body);
  fetchMock.mockResolvedValueOnce({ status, text: async () => text } as unknown as Response);
}

function respondError(status: number, code: string) {
  respond(status, { error: { code, message: 'text' } });
}

function sent() {
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, { method, headers, body }] = fetchMock.mock.calls[0];
  return { url, method, headers, body };
}

function aborted(): AbortSignal {
  const controller = new AbortController();
  controller.abort();
  return controller.signal;
}

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  process.env.EXPO_PUBLIC_API_URL = HOST;
  setTokenGetter(() => 'token-1');
});

afterEach(() => {
  jest.restoreAllMocks();
  setTokenGetter(null);
  globalThis.fetch = realFetch;
  if (realAddress === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = realAddress;
});

const MONEY = { amount_cents: 30000, note: 'Карта' };
const SPEND = { amount_cents: 5000, category_id: 2, date: '2026-12-31' };
const DEPOSIT = {
  id: 5,
  amount_cents: 30000,
  note: '',
  author_id: 1,
  created_at: '2026-12-31T12:12:52.454371Z',
};

it('getSavings', async () => {
  const savings = { balance_cents: 25000, updated_at: '2026-12-31T12:12:52.497126Z' };
  respond(200, savings);
  await expect(getSavings()).resolves.toEqual(savings);
  expect(sent()).toEqual({ url: `${API}/savings`, method: 'GET', headers: AUTH });
});

it.each([
  [undefined, ''],
  [{}, ''],
  [{ limit: undefined, offset: undefined }, ''],
  [{ limit: 20 }, '?limit=20'],
  [{ limit: 20, offset: 0 }, '?limit=20&offset=0'],
])('getSavingsDeposits: страница %j', async (page, suffix) => {
  respond(200, [DEPOSIT]);
  await expect(getSavingsDeposits(page)).resolves.toEqual([DEPOSIT]);
  expect(sent()).toEqual({ url: `${API}/savings/deposits${suffix}`, method: 'GET', headers: AUTH });
});

it.each<[name: string, path: string, body: object, call: () => Promise<unknown>]>([
  ['depositSavings', '/savings/deposit', MONEY, () => depositSavings(MONEY, 'key-1')],
  ['spendSavings', '/savings/spend', SPEND, () => spendSavings(SPEND, 'key-1')],
  ['createOpeningBalance', '/balances/opening', MONEY, () => createOpeningBalance(MONEY, 'key-1')],
])('%s шлёт ключ и тело без изменений', async (_name, path, body, call) => {
  const request = jest.spyOn(client, 'request');
  const response = { id: 5, amount_cents: 30000 };
  respond(201, response);
  await expect(call()).resolves.toEqual(response);
  expect(sent()).toEqual({
    url: `${API}${path}`,
    method: 'POST',
    headers: { ...JSON_AUTH, 'Idempotency-Key': 'key-1' },
    body: JSON.stringify(body),
  });
  expect(request.mock.calls[0][2]?.body).toBe(body);
});

it.each<[name: string, path: string, call: () => Promise<void>]>([
  ['cancelSavingsDeposit', '/savings/deposits/5/cancel', () => cancelSavingsDeposit(5)],
  ['cancelSavingsSpend', '/savings/spends/7/cancel', () => cancelSavingsSpend(7)],
])('%s без тела и ключа', async (_name, path, call) => {
  respond(204);
  await expect(call()).resolves.toBeUndefined();
  expect(sent()).toEqual({ url: `${API}${path}`, method: 'POST', headers: AUTH });
});

it.each<[name: string, status: number, code: string, call: () => Promise<unknown>]>([
  ['spendSavings', 409, 'insufficient_funds', () => spendSavings(SPEND, 'key-1')],
  ['cancelSavingsDeposit', 409, 'conflict', () => cancelSavingsDeposit(5)],
  ['cancelSavingsSpend', 404, 'not_found', () => cancelSavingsSpend(7)],
  ['createOpeningBalance', 400, 'validation_error', () => createOpeningBalance(MONEY, 'key-1')],
])('%s при %i отклоняется ApiError', async (_name, status, code, call) => {
  respondError(status, code);
  const promise = call();
  await expect(promise).rejects.toBeInstanceOf(ApiError);
  await expect(promise).rejects.toMatchObject({ status, code });
});

it.each<[name: string, call: (signal: AbortSignal) => Promise<unknown>]>([
  ['getSavings', getSavings],
  ['getSavingsDeposits', (signal) => getSavingsDeposits({}, signal)],
])('%s с прерванным signal не отправляется', async (_name, call) => {
  await expect(call(aborted())).rejects.toBeInstanceOf(RequestAbortedError);
  expect(fetchMock).not.toHaveBeenCalled();
});
