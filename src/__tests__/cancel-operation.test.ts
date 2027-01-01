import { cancelOperation } from '@/api/cancelOperation';
import { ApiError, NoResponseError, request } from '@/api/client';

jest.mock('@/api/client', () => ({
  ...jest.requireActual<object>('@/api/client'),
  request: jest.fn(),
}));

const send = jest.mocked(request);

beforeEach(() => {
  send.mockReset().mockResolvedValue(undefined);
});

test.each([
  ['manual', 'DELETE', '/transactions/7'],
  ['savings_spend', 'POST', '/savings/spends/7/cancel'],
] as const)('%s: %s %s', async (source, method, path) => {
  expect(await cancelOperation({ id: 7, source })).toBe('done');
  expect(send.mock.calls).toEqual([[method, path]]);
});

test('операции уже нет: не ошибка, но отличается', async () => {
  send.mockRejectedValue(new ApiError(404, 'not_found'));
  await expect(cancelOperation({ id: 7, source: 'manual' })).resolves.toBe('gone');
});

test.each([
  new ApiError(409, 'conflict'),
  new ApiError(500, 'internal_error'),
  new NoResponseError('network', null),
  new NoResponseError('bad_response', 404),
])('%s остаётся ошибкой', async (error) => {
  send.mockRejectedValue(error);
  await expect(cancelOperation({ id: 7, source: 'savings_spend' })).rejects.toBe(error);
  expect(send).toHaveBeenCalledTimes(1);
});
