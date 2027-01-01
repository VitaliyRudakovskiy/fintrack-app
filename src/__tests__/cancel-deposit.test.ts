import { cancelDeposit } from '@/api/cancelDeposit';
import { ApiError, NoResponseError } from '@/api/client';
import { cancelGoalDeposit, getGoal, type Goal } from '@/api/goals';
import { cancelSavingsDeposit } from '@/api/savings';

jest.mock('@/api/savings', () => ({ cancelSavingsDeposit: jest.fn() }));
jest.mock('@/api/goals', () => ({ cancelGoalDeposit: jest.fn(), getGoal: jest.fn() }));

const savings = jest.mocked(cancelSavingsDeposit);
const goal = jest.mocked(cancelGoalDeposit);
const load = jest.mocked(getGoal);
const SAVINGS = { kind: 'savingsDeposit', id: 5 } as const;
const GOAL = { kind: 'goalDeposit', id: 6, goalId: 7 } as const;

const conflict = new ApiError(409, 'conflict');
const missing = new ApiError(404, 'not_found');
const unauthorized = new ApiError(401, 'unauthorized');
const lost = new NoResponseError('network', null);

beforeEach(() => {
  for (const mock of [savings, goal, load]) mock.mockReset();
});

test('копилка и цель отменяются разными запросами, по одному', async () => {
  expect(await cancelDeposit(SAVINGS)).toBe('cancelled');
  expect([savings.mock.calls, goal.mock.calls]).toEqual([[[5]], []]);
  expect(await cancelDeposit(GOAL)).toBe('cancelled');
  expect([savings.mock.calls, goal.mock.calls]).toEqual([[[5]], [[6]]]);
  expect(load).not.toHaveBeenCalled();
});

test.each([
  ['уже отменено', conflict, 'cancelled'],
  ['пополнения нет', missing, 'cancelled'],
  ['деньги потрачены', new ApiError(409, 'insufficient_funds'), 'spent'],
  ['нет ответа', lost, 'failed'],
  ['ошибка сервера', new ApiError(500, 'internal_error'), 'failed'],
  ['другой отказ', new ApiError(400, 'validation_error'), 'failed'],
  ['сеанс кончился', unauthorized, 'signedOut'],
])('копилка, %s', async (_name, error, outcome) => {
  savings.mockRejectedValue(error);
  expect(await cancelDeposit(SAVINGS)).toBe(outcome);
  expect(savings).toHaveBeenCalledTimes(1);
  expect(load).not.toHaveBeenCalled();
});

test.each([
  ['пополнения нет', missing, 'cancelled'],
  ['нет ответа', lost, 'failed'],
  ['сеанс кончился', unauthorized, 'signedOut'],
])('цель, %s: саму цель не спрашивали', async (_name, error, outcome) => {
  goal.mockRejectedValue(error);
  expect(await cancelDeposit(GOAL)).toBe(outcome);
  expect(load).not.toHaveBeenCalled();
});

test.each([
  ['закрыта', async () => ({ status: 'archived' }) as Goal, 'archived'],
  ['открыта, значит, уже отменено', async () => ({ status: 'active' }) as Goal, 'cancelled'],
  ['не прочиталась', async () => Promise.reject(lost), 'failed'],
  ['сеанс кончился', async () => Promise.reject(unauthorized), 'signedOut'],
])('цель, конфликт: %s', async (_name, answer, outcome) => {
  goal.mockRejectedValue(conflict);
  load.mockImplementation(answer);
  expect(await cancelDeposit(GOAL)).toBe(outcome);
  expect(load.mock.calls).toEqual([[7]]);
  expect(goal).toHaveBeenCalledTimes(1);
});
