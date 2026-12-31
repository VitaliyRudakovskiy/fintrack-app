import { ApiError, RequestAbortedError, setTokenGetter } from '@/api/client';
import { getSummary } from '@/api/reports';

const HOST = 'http://host';
const API = `${HOST}/api/v1`;
const AUTH = { Authorization: 'Bearer token-1' };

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

const SUMMARY = {
  from: '2026-12-01',
  to: '2026-12-31',
  income_cents: 210000,
  expense_cents: 9270,
  balance_cents: 200730,
  by_category: [
    { category_id: 1, name: 'Зарплата', type: 'income', amount_cents: 210000 },
    { category_id: 2, name: 'Продукты', type: 'expense', amount_cents: 9270 },
  ],
};
const EMPTY = {
  from: '2000-01-01',
  to: '2000-01-31',
  income_cents: 0,
  expense_cents: 0,
  balance_cents: 0,
  by_category: [],
};

it.each([
  ['месяц с операциями', SUMMARY],
  ['пустой месяц', EMPTY],
])('getSummary: %s', async (_name, summary) => {
  const { from, to } = summary;
  respond(200, summary);
  await expect(getSummary(from, to)).resolves.toEqual(summary);
  expect(sent()).toEqual({
    url: `${API}/reports/summary?from=${from}&to=${to}`,
    method: 'GET',
    headers: AUTH,
  });
});

it('getSummary при 400 отклоняется ApiError', async () => {
  respondError(400, 'validation_error');
  const promise = getSummary('2026-12-31', '2026-12-01');
  await expect(promise).rejects.toBeInstanceOf(ApiError);
  await expect(promise).rejects.toMatchObject({ status: 400, code: 'validation_error' });
});

it('getSummary с прерванным signal не отправляется', async () => {
  const promise = getSummary('2026-12-01', '2026-12-31', aborted());
  await expect(promise).rejects.toBeInstanceOf(RequestAbortedError);
  expect(fetchMock).not.toHaveBeenCalled();
});
