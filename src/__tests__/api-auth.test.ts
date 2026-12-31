import { getMe, login, logout } from '@/api/auth';
import { ApiError, RequestAbortedError, setTokenGetter } from '@/api/client';
import { getProfiles } from '@/api/profiles';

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

const PROFILE = {
  id: 1,
  name: 'Анна',
  login: 'anna',
  color: '#C2553A',
  balance_cents: 205730,
  salary_dates: [5, 20],
  created_at: '2026-12-31T12:12:51.941899Z',
  updated_at: '2026-12-31T12:12:51.941899Z',
};
const CREDENTIALS = { login: 'anna', password: 'secret-1' };

it('login уходит без Authorization, даже если токен есть', async () => {
  const response = { token: 'token-2', profile: PROFILE };
  respond(200, response);
  await expect(login(CREDENTIALS)).resolves.toEqual(response);
  expect(sent()).toEqual({
    url: `${API}/auth/login`,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(CREDENTIALS),
  });
});

it('getMe', async () => {
  respond(200, PROFILE);
  await expect(getMe()).resolves.toEqual(PROFILE);
  expect(sent()).toEqual({ url: `${API}/auth/me`, method: 'GET', headers: AUTH });
});

it('getProfiles', async () => {
  const profiles = [{ id: 1, name: 'Анна', color: '#C2553A' }];
  respond(200, profiles);
  await expect(getProfiles()).resolves.toEqual(profiles);
  expect(sent()).toEqual({ url: `${API}/profiles`, method: 'GET', headers: AUTH });
});

it('logout при 204 завершается без значения', async () => {
  respond(204);
  await expect(logout()).resolves.toBeUndefined();
  expect(sent()).toEqual({ url: `${API}/auth/logout`, method: 'POST', headers: AUTH });
});

it.each<[name: string, call: () => Promise<unknown>]>([
  ['login', () => login(CREDENTIALS)],
  ['logout', () => logout()],
  ['getMe', () => getMe()],
  ['getProfiles', () => getProfiles()],
])('%s при 401 отклоняется ApiError', async (_name, call) => {
  respondError(401, 'unauthorized');
  const promise = call();
  await expect(promise).rejects.toBeInstanceOf(ApiError);
  await expect(promise).rejects.toMatchObject({ status: 401, code: 'unauthorized' });
});

it.each<[name: string, call: (signal: AbortSignal) => Promise<unknown>]>([
  ['getMe', getMe],
  ['getProfiles', getProfiles],
])('%s с прерванным signal не отправляется', async (_name, call) => {
  await expect(call(aborted())).rejects.toBeInstanceOf(RequestAbortedError);
  expect(fetchMock).not.toHaveBeenCalled();
});
