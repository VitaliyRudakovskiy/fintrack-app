import { ApiError } from '@/api/client';
import { NotSentError, type MoneyState, type NotSentReason } from '@/api/useMoneyMutation';
import { moneyBanner } from '@/components/operation/moneyFormState';
import type { MoneyKind } from '@/lib/pendingOperation';

const state = (status: MoneyState['status'], error: Error | null = null): MoneyState => ({
  status,
  operation: null,
  error,
  data: null,
});
const IDLE = state('idle');
const refusal = state('failed', new ApiError(400, 'invalid_input'));
const conflict = new ApiError(409, 'idempotency_conflict');
const notSent = (...args: ConstructorParameters<typeof NotSentError>) =>
  state('failed', new NotSentError(...args));

const noResponse = (kind: MoneyKind) => ({
  text: `Нет ответа. Повтор не ${kind === 'openingBalance' ? 'внесёт' : 'спишет'} деньги дважды.`,
  action: { label: 'Повторить', kind: 'retry' },
});

describe.each([
  'transaction',
  'savingsSpend',
  'savingsDeposit',
  'goalDeposit',
  'openingBalance',
] as const)('%s', (kind) => {
  test.each([IDLE, state('sending'), state('done')])('$status: полосы нет', (current) => {
    expect(moneyBanner(kind, current)).toBeNull();
    // Прежний отказ не висит, пока идёт новая отправка.
    if (current.status !== 'idle') expect(moneyBanner(kind, current, refusal)).toBeNull();
  });

  test.each([null, new Error('нет сети'), new ApiError(500, 'internal')])(
    'исход неизвестен (%s): безопасный повтор',
    (error) => {
      expect(moneyBanner(kind, state('noResponse', error))).toEqual(noResponse(kind));
      expect(moneyBanner(kind, state('noResponse', error), refusal)).toEqual(noResponse(kind));
    },
  );

  test('отказ виден, пока экран его помнит', () => {
    expect(moneyBanner(kind, refusal)).toBeNull();
    expect(moneyBanner(kind, refusal, refusal)).not.toBeNull();
  });

  test.each(['noProfile', 'busy', 'storage', 'key', 'invalid'] as const)(
    'не отправлено (%s)',
    (reason) => {
      expect(moneyBanner(kind, IDLE, notSent(reason))).toEqual({
        text: 'Операция не отправлена. Попробуйте ещё раз',
      });
    },
  );
});

test.each([
  ['transaction', 'Не удалось записать. Проверьте данные'],
  ['savingsDeposit', 'Не удалось пополнить. Попробуйте ещё раз'],
  ['goalDeposit', 'Не удалось пополнить. Попробуйте ещё раз'],
] as const)('%s: отказ сервера', (kind, text) => {
  expect(moneyBanner(kind, refusal, refusal)).toEqual({ text });
});

test.each([
  ['goalDeposit', 409, 'conflict', 'Цель уже закрыта'],
  ['goalDeposit', 404, 'not_found', 'Цель удалена'],
  ['savingsDeposit', 409, 'conflict', 'Не удалось пополнить. Попробуйте ещё раз'],
] as const)('%s: %s %s', (kind, status, code, text) => {
  const lost = state('failed', new ApiError(status, code));
  expect(moneyBanner(kind, lost, lost)).toEqual({ text });
});

test.each([
  ['transaction', 'Вероятно, запись прошла. Проверьте операции', 'Открыть операции'],
  ['savingsDeposit', 'Вероятно, запись прошла. Проверьте накопления', 'Открыть накопления'],
] as const)('%s: ключ уже занят или записи больше нет, повтора нет', (kind, text, spoken) => {
  for (const error of [conflict, new NotSentError('gone' as NotSentReason)]) {
    expect(moneyBanner(kind, state('noResponse', error))).toEqual({
      text,
      action: { label: 'Открыть', spoken, kind: 'leave' },
    });
  }
});

test.each([
  ['transaction', 'Повторить уже нельзя. Проверьте операции', 'Открыть операции'],
  ['savingsDeposit', 'Повторить уже нельзя. Проверьте накопления', 'Открыть накопления'],
] as const)('%s: запись устарела, повтора нет', (kind, text, spoken) => {
  expect(moneyBanner(kind, state('expired'))).toEqual({
    text,
    action: { label: 'Открыть', spoken, kind: 'leave' },
  });
});

test.each([
  ['transaction', 'savingsDeposit', 'завершите пополнение', '/deposit', 'Открыть пополнение'],
  ['openingBalance', 'goalDeposit', 'завершите пополнение', '/deposit', 'Открыть пополнение'],
  ['openingBalance', 'transaction', 'завершите расход', '/operation/new', 'Открыть расход'],
  ['savingsDeposit', 'income', 'завершите доход', '/operation/new', 'Открыть доход'],
  ['savingsSpend', 'goalDeposit', 'завершите пополнение', '/deposit', 'Открыть пополнение'],
  ['savingsDeposit', 'transaction', 'завершите расход', '/operation/new', 'Открыть расход'],
  ['goalDeposit', 'savingsSpend', 'завершите расход', '/operation/new', 'Открыть расход'],
  [
    'goalDeposit',
    'openingBalance',
    'начальный остаток',
    '/opening-balance',
    'Открыть начальный остаток',
  ],
] as const)('%s: не завершена операция другого вида, %s', (kind, other, text, path, spoken) => {
  expect(moneyBanner(kind, IDLE, notSent('pending', other))).toEqual({
    text: `Не отправлено. Сначала ${text}`,
    action: { label: 'Открыть', spoken, kind: 'open', path },
  });
});
