import * as client from '@/api/client';
import { ApiError, RequestAbortedError, setTokenGetter } from '@/api/client';
import {
  archiveGoal,
  cancelGoalDeposit,
  createGoal,
  deleteGoal,
  depositGoal,
  getGoal,
  getGoalDeposits,
  getGoals,
  updateGoal,
} from '@/api/goals';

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

const GOAL = {
  id: 3,
  name: 'Велопоход',
  target_cents: 300000,
  current_cents: 20000,
  status: 'active',
  archived_amount_cents: null,
  archived_at: null,
  created_at: '2026-12-31T12:12:52.511339Z',
  updated_at: '2026-12-31T12:12:52.511339Z',
};
const INPUT = { name: 'Велопоход', target_cents: null };
const MONEY = { amount_cents: 20000, note: 'Аванс' };

it.each<
  [
    name: string,
    call: () => Promise<unknown>,
    method: string,
    path: string,
    response: unknown,
    body: object | undefined,
  ]
>([
  ['getGoals', () => getGoals(), 'GET', '/goals', [GOAL], undefined],
  ['getGoal', () => getGoal(3), 'GET', '/goals/3', GOAL, undefined],
  ['createGoal', () => createGoal(INPUT), 'POST', '/goals', GOAL, INPUT],
  ['updateGoal', () => updateGoal(3, INPUT), 'PUT', '/goals/3', GOAL, INPUT],
  ['deleteGoal', () => deleteGoal(3), 'DELETE', '/goals/3', undefined, undefined],
  ['archiveGoal', () => archiveGoal(3, 0), 'POST', '/goals/3/archive', GOAL, { expected_cents: 0 }],
  [
    'cancelGoalDeposit',
    () => cancelGoalDeposit(8),
    'POST',
    '/goals/deposits/8/cancel',
    undefined,
    undefined,
  ],
])('%s', async (_name, call, method, path, response, body) => {
  respond(response === undefined ? 204 : 200, response);
  await expect(call()).resolves.toEqual(response);
  expect(sent()).toEqual({
    url: `${API}${path}`,
    method,
    headers: body ? JSON_AUTH : AUTH,
    body: body && JSON.stringify(body),
  });
});

it.each([
  [undefined, ''],
  [{}, ''],
  [{ limit: 20, offset: undefined }, '?limit=20'],
  [{ limit: 20, offset: 40 }, '?limit=20&offset=40'],
])('getGoalDeposits: страница %j', async (page, suffix) => {
  respond(200, []);
  await expect(getGoalDeposits(3, page)).resolves.toEqual([]);
  expect(sent()).toEqual({ url: `${API}/goals/3/deposits${suffix}`, method: 'GET', headers: AUTH });
});

it('depositGoal шлёт ключ и тело без изменений', async () => {
  const request = jest.spyOn(client, 'request');
  const receipt = { id: 8, goal_id: 3, amount_cents: 20000 };
  respond(201, receipt);
  await expect(depositGoal(3, MONEY, 'key-1')).resolves.toEqual(receipt);
  expect(sent()).toEqual({
    url: `${API}/goals/3/deposit`,
    method: 'POST',
    headers: { ...JSON_AUTH, 'Idempotency-Key': 'key-1' },
    body: JSON.stringify(MONEY),
  });
  expect(request.mock.calls[0][2]?.body).toBe(MONEY);
});

it.each<[name: string, call: () => Promise<unknown>]>([
  ['updateGoal', () => updateGoal(3, INPUT)],
  ['deleteGoal', () => deleteGoal(3)],
  ['depositGoal', () => depositGoal(3, MONEY, 'key-1')],
  ['archiveGoal', () => archiveGoal(3, 20000)],
  ['cancelGoalDeposit', () => cancelGoalDeposit(8)],
])('%s при 409 отклоняется ApiError', async (_name, call) => {
  respondError(409, 'conflict');
  const promise = call();
  await expect(promise).rejects.toBeInstanceOf(ApiError);
  await expect(promise).rejects.toMatchObject({ status: 409, code: 'conflict' });
});

it.each<[name: string, call: (signal: AbortSignal) => Promise<unknown>]>([
  ['getGoals', getGoals],
  ['getGoal', (signal) => getGoal(3, signal)],
  ['getGoalDeposits', (signal) => getGoalDeposits(3, {}, signal)],
])('%s с прерванным signal не отправляется', async (_name, call) => {
  await expect(call(aborted())).rejects.toBeInstanceOf(RequestAbortedError);
  expect(fetchMock).not.toHaveBeenCalled();
});
