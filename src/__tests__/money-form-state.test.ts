import { ApiError } from '@/api/client';
import { NotSentError, type MoneyState, type NotSentReason } from '@/api/useMoneyMutation';
import { moneyBanner } from '@/components/operation/moneyFormState';

const state = (status: MoneyState['status'], error: Error | null = null): MoneyState => ({
  status,
  operation: null,
  error,
  data: null,
});
const IDLE = state('idle');
const refusal = state('failed', new ApiError(400, 'invalid_input'));
const conflict = new ApiError(409, 'idempotency_conflict');
const notSent = (reason: NotSentReason) => state('failed', new NotSentError(reason));

const NO_RESPONSE = {
  text: 'Нет ответа. Повтор не спишет деньги дважды.',
  action: { label: 'Повторить', kind: 'retry' },
};

describe.each(['transaction', 'savingsSpend', 'savingsDeposit'] as const)('%s', (kind) => {
  test.each([IDLE, state('sending'), state('done')])('$status: полосы нет', (current) => {
    expect(moneyBanner(kind, current)).toBeNull();
    // Прежний отказ не висит, пока идёт новая отправка.
    if (current.status !== 'idle') expect(moneyBanner(kind, current, refusal)).toBeNull();
  });

  test.each([null, new Error('нет сети'), new ApiError(500, 'internal')])(
    'исход неизвестен (%s): безопасный повтор',
    (error) => {
      expect(moneyBanner(kind, state('noResponse', error))).toEqual(NO_RESPONSE);
      expect(moneyBanner(kind, state('noResponse', error), refusal)).toEqual(NO_RESPONSE);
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
] as const)('%s: отказ сервера', (kind, text) => {
  expect(moneyBanner(kind, refusal, refusal)).toEqual({ text });
});

test.each([
  [
    'transaction',
    'Операция, вероятно, уже записана. Проверьте список операций',
    'Открыть операции',
  ],
  [
    'savingsDeposit',
    'Пополнение, вероятно, уже записано. Проверьте накопления',
    'Открыть накопления',
  ],
] as const)('%s: ключ уже занят или записи больше нет, повтора нет', (kind, text, label) => {
  for (const error of [conflict, new NotSentError('gone' as NotSentReason)]) {
    expect(moneyBanner(kind, state('noResponse', error))).toEqual({
      text,
      action: { label, kind: 'leave' },
    });
  }
});

test.each([
  [
    'transaction',
    'Прошлую операцию повторить уже нельзя. Проверьте список операций',
    'Открыть операции',
  ],
  [
    'savingsDeposit',
    'Прошлое пополнение повторить уже нельзя. Проверьте накопления',
    'Открыть накопления',
  ],
] as const)('%s: запись устарела, повтора нет', (kind, text, label) => {
  expect(moneyBanner(kind, state('expired'))).toEqual({ text, action: { label, kind: 'leave' } });
});

test.each([
  ['transaction', 'Сначала завершите пополнение копилки. Эта операция не отправлена.'],
  ['savingsDeposit', 'Сначала завершите запись расхода. Это пополнение не отправлено.'],
] as const)('%s: не завершена операция другого вида', (kind, text) => {
  expect(moneyBanner(kind, IDLE, notSent('pending'))).toEqual({
    text,
    action: { label: 'Открыть', kind: 'open' },
  });
});
