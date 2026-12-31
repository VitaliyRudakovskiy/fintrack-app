import * as client from '@/api/client';
import { ApiError, RequestAbortedError, setTokenGetter } from '@/api/client';
import {
  createTransaction,
  deleteTransaction,
  getTransactions,
  type TransactionFilters,
  type TransactionInput,
} from '@/api/transactions';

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

const BODY: TransactionInput = {
  amount_cents: 4270,
  type: 'expense',
  category_id: 2,
  date: '2026-12-31',
  note: 'На неделю',
};
const TRANSACTION = {
  ...BODY,
  id: 2,
  author_id: 1,
  source: 'manual',
  created_at: '2026-12-31T12:12:52.355288Z',
};

it.each([201, 200])('createTransaction возвращает операцию при %i', async (status) => {
  const request = jest.spyOn(client, 'request');
  respond(status, TRANSACTION);
  await expect(createTransaction(BODY, 'key-1')).resolves.toEqual(TRANSACTION);
  expect(sent()).toEqual({
    url: `${API}/transactions`,
    method: 'POST',
    headers: { ...JSON_AUTH, 'Idempotency-Key': 'key-1' },
    body: JSON.stringify(BODY),
  });
  expect(request.mock.calls[0][2]?.body).toBe(BODY);
});

it.each<[name: string, filters: TransactionFilters | undefined, suffix: string]>([
  ['без фильтров', undefined, ''],
  ['пустые фильтры', {}, ''],
  ['поля undefined', { from: undefined, type: undefined, category_id: undefined }, ''],
  ['часть фильтров', { type: 'income', author_id: undefined, offset: 0 }, '?type=income&offset=0'],
  [
    'все фильтры',
    {
      from: '2026-12-01',
      to: '2026-12-31',
      type: 'expense',
      category_id: 2,
      author_id: 1,
      limit: 100,
      offset: 50,
    },
    '?from=2026-12-01&to=2026-12-31&type=expense&category_id=2&author_id=1&limit=100&offset=50',
  ],
])('getTransactions: %s', async (_name, filters, suffix) => {
  respond(200, [TRANSACTION]);
  await expect(getTransactions(filters)).resolves.toEqual([TRANSACTION]);
  expect(sent()).toEqual({ url: `${API}/transactions${suffix}`, method: 'GET', headers: AUTH });
});

it('deleteTransaction', async () => {
  respond(204);
  await expect(deleteTransaction(2)).resolves.toBeUndefined();
  expect(sent()).toEqual({ url: `${API}/transactions/2`, method: 'DELETE', headers: AUTH });
});

it.each<[name: string, status: number, code: string, call: () => Promise<unknown>]>([
  ['createTransaction', 409, 'idempotency_conflict', () => createTransaction(BODY, 'key-1')],
  ['getTransactions', 400, 'validation_error', () => getTransactions({ limit: 101 })],
  ['deleteTransaction', 404, 'not_found', () => deleteTransaction(2)],
])('%s при %i отклоняется ApiError', async (_name, status, code, call) => {
  respondError(status, code);
  const promise = call();
  await expect(promise).rejects.toBeInstanceOf(ApiError);
  await expect(promise).rejects.toMatchObject({ status, code });
});

it('getTransactions с прерванным signal не отправляется', async () => {
  await expect(getTransactions({}, aborted())).rejects.toBeInstanceOf(RequestAbortedError);
  expect(fetchMock).not.toHaveBeenCalled();
});
