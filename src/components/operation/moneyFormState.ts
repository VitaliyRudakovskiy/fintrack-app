import { ApiError } from '@/api/client';
import { NotSentError, type MoneyState } from '@/api/useMoneyMutation';

export type FormKind = 'transaction' | 'savingsSpend' | 'savingsDeposit';

/** retry: отправить ещё раз; leave: забыть операцию и проверить список; open: другая форма. */
type BannerAction = { label: string; kind: 'retry' | 'leave' | 'open' };

export type MoneyBanner = { text: string; action?: BannerAction } | null;

export const NO_RESPONSE = 'Нет ответа. Повтор не спишет деньги дважды.';

const OPERATION = {
  refused: 'Не удалось записать. Проверьте данные',
  recorded: 'Операция, вероятно, уже записана. Проверьте список операций',
  expired: 'Прошлую операцию повторить уже нельзя. Проверьте список операций',
  pending: 'Сначала завершите пополнение копилки. Эта операция не отправлена.',
  leave: 'Открыть операции',
} as const;

const TEXTS = {
  transaction: OPERATION,
  savingsSpend: OPERATION,
  savingsDeposit: {
    refused: 'Не удалось пополнить. Попробуйте ещё раз',
    recorded: 'Пополнение, вероятно, уже записано. Проверьте накопления',
    expired: 'Прошлое пополнение повторить уже нельзя. Проверьте накопления',
    pending: 'Сначала завершите запись расхода. Это пополнение не отправлено.',
    leave: 'Открыть накопления',
  },
} as const satisfies Record<FormKind, Record<string, string>>;

/** Полоса ошибки в форме. lastResult: чем кончилась последняя попытка, пока ввод не менялся. */
export function moneyBanner(
  kind: FormKind,
  { status, error }: MoneyState,
  lastResult?: MoneyState,
): MoneyBanner {
  const texts = TEXTS[kind];
  const leave: BannerAction = { label: texts.leave, kind: 'leave' };

  if (status === 'sending' || status === 'done') return null;
  if (status === 'expired') return { text: texts.expired, action: leave };
  if (status === 'noResponse') {
    // Повтор с этим ключом сервер уже не примет, или повторять уже нечего.
    const conflict = error instanceof ApiError && error.code === 'idempotency_conflict';
    if (conflict || (error instanceof NotSentError && error.reason === 'gone')) {
      return { text: texts.recorded, action: leave };
    }
    return {
      text: NO_RESPONSE,
      action: { label: 'Повторить', kind: 'retry' },
    };
  }

  // Незавершённую операцию другого вида общее состояние не показывает, она есть только в ответе.
  if (lastResult?.status !== 'failed') return null;
  if (!(lastResult.error instanceof NotSentError)) return { text: texts.refused };
  if (lastResult.error.reason === 'pending') {
    return { text: texts.pending, action: { label: 'Открыть', kind: 'open' } };
  }
  return { text: 'Операция не отправлена. Попробуйте ещё раз' };
}
