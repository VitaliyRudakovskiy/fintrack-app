import {
  createCategory,
  deleteCategory,
  getCategories,
  updateCategory,
  type CategoryInput,
} from '@/api/categories';
import { ApiError, RequestAbortedError, setTokenGetter } from '@/api/client';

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

const INPUT: CategoryInput = {
  name: 'Продукты',
  type: 'expense',
  icon: 'shopping-cart',
  color: '#B8862B',
};
const CATEGORY = {
  ...INPUT,
  id: 2,
  created_at: '2026-12-31T12:12:52.332477Z',
  updated_at: '2026-12-31T12:12:52.332477Z',
};

type OptionalKeys<T> = { [K in keyof T]-?: object extends Pick<T, K> ? K : never }[keyof T];
type HasOptional<T> = [OptionalKeys<T>] extends [never] ? false : true;

it('getCategories', async () => {
  respond(200, [CATEGORY]);
  await expect(getCategories()).resolves.toEqual([CATEGORY]);
  expect(sent()).toEqual({ url: `${API}/categories`, method: 'GET', headers: AUTH });
});

it('createCategory', async () => {
  respond(201, CATEGORY);
  await expect(createCategory(INPUT)).resolves.toEqual(CATEGORY);
  expect(sent()).toEqual({
    url: `${API}/categories`,
    method: 'POST',
    headers: JSON_AUTH,
    body: JSON.stringify(INPUT),
  });
});

it('updateCategory передаёт пустые значок и цвет как null', async () => {
  const input: CategoryInput = { ...INPUT, icon: null, color: null };
  respond(200, { ...CATEGORY, ...input });
  await expect(updateCategory(2, input)).resolves.toEqual({ ...CATEGORY, ...input });
  expect(sent()).toEqual({
    url: `${API}/categories/2`,
    method: 'PUT',
    headers: JSON_AUTH,
    body: '{"name":"Продукты","type":"expense","icon":null,"color":null}',
  });
});

it('updateCategory требует все четыре поля', () => {
  // Проверяет typecheck: с необязательным полем присваивание не скомпилируется.
  const hasOptional: HasOptional<Parameters<typeof updateCategory>[1]> = false;
  const keys: Record<keyof Parameters<typeof updateCategory>[1], true> = {
    name: true,
    type: true,
    icon: true,
    color: true,
  };
  expect(hasOptional).toBe(false);
  expect(Object.keys(keys)).toHaveLength(4);
});

it('deleteCategory', async () => {
  respond(204);
  await expect(deleteCategory(2)).resolves.toBeUndefined();
  expect(sent()).toEqual({ url: `${API}/categories/2`, method: 'DELETE', headers: AUTH });
});

it.each<[name: string, call: () => Promise<unknown>]>([
  ['createCategory', () => createCategory(INPUT)],
  ['updateCategory', () => updateCategory(2, INPUT)],
  ['deleteCategory', () => deleteCategory(2)],
])('%s при 409 отклоняется ApiError', async (_name, call) => {
  respondError(409, 'conflict');
  const promise = call();
  await expect(promise).rejects.toBeInstanceOf(ApiError);
  await expect(promise).rejects.toMatchObject({ status: 409, code: 'conflict' });
});

it('getCategories с прерванным signal не отправляется', async () => {
  await expect(getCategories(aborted())).rejects.toBeInstanceOf(RequestAbortedError);
  expect(fetchMock).not.toHaveBeenCalled();
});
