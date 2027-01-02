import { ApiError } from '@/api/client';
import { NotSentError, type MoneyState } from '@/api/useMoneyMutation';
import type { MoneyKind } from '@/lib/pendingOperation';

/** retry: отправить ещё раз; leave: забыть операцию и проверить список; open: другая форма. */
type BannerAction =
  | { label: string; kind: 'retry' }
  | { label: string; spoken: string; kind: 'leave' }
  | {
      label: string;
      spoken: string;
      kind: 'open';
      path: (typeof PENDING)[keyof typeof PENDING]['path'];
    };

export type MoneyBanner = { text: string; action?: BannerAction } | null;

/** На экране 360 рядом с действием у полосы должно быть не больше двух строк. */
export const NO_RESPONSE = 'Нет ответа. Повтор не спишет деньги дважды.';
export const OPENING_NO_RESPONSE = 'Нет ответа. Повтор не внесёт деньги дважды.';

/** Коротко, чтобы полоса не выросла. Что откроется, называет spoken. */
const OPEN = 'Открыть';

/** Почему в выбранную цель пополнить уже нельзя. */
export type LostGoal = 'closed' | 'deleted';

export const LOST_GOAL = {
  closed: 'Цель уже закрыта',
  deleted: 'Цель удалена',
} as const satisfies Record<LostGoal, string>;

const OPERATION = {
  refused: 'Не удалось записать. Проверьте данные',
  recorded: 'Вероятно, запись прошла. Проверьте операции',
  expired: 'Повторить уже нельзя. Проверьте операции',
  leave: 'Открыть операции',
} as const;

const DEPOSIT = {
  refused: 'Не удалось пополнить. Попробуйте ещё раз',
  recorded: 'Вероятно, запись прошла. Проверьте накопления',
  expired: 'Повторить уже нельзя. Проверьте накопления',
  leave: 'Открыть накопления',
} as const;

const OPENING = {
  refused: 'Не удалось внести остаток. Проверьте данные',
  recorded: 'Вероятно, остаток внесён. Проверьте баланс',
  expired: 'Повторить уже нельзя. Проверьте баланс',
  leave: 'Проверить баланс',
} as const;

const TEXTS = {
  transaction: OPERATION,
  savingsSpend: OPERATION,
  savingsDeposit: DEPOSIT,
  goalDeposit: DEPOSIT,
  openingBalance: OPENING,
} as const satisfies Record<MoneyKind, Record<string, string>>;

/** Незавершённая операция, которую надо завершить раньше этой. */
const PENDING = {
  transaction: {
    text: 'Не отправлено. Сначала завершите расход',
    spoken: 'Открыть расход',
    path: '/operation/new',
  },
  income: {
    text: 'Не отправлено. Сначала завершите доход',
    spoken: 'Открыть доход',
    path: '/operation/new',
  },
  savingsSpend: {
    text: 'Не отправлено. Сначала завершите расход',
    spoken: 'Открыть расход',
    path: '/operation/new',
  },
  savingsDeposit: {
    text: 'Не отправлено. Сначала завершите пополнение',
    spoken: 'Открыть пополнение',
    path: '/deposit',
  },
  goalDeposit: {
    text: 'Не отправлено. Сначала завершите пополнение',
    spoken: 'Открыть пополнение',
    path: '/deposit',
  },
  openingBalance: {
    text: 'Не отправлено. Сначала начальный остаток',
    spoken: 'Открыть начальный остаток',
    path: '/opening-balance',
  },
} as const satisfies Record<MoneyKind | 'income', { text: string; spoken: string; path: string }>;

/** Отказ сервера, после которого нужна другая цель. */
export function refusedGoal(error: Error | null): LostGoal | null {
  if (!(error instanceof ApiError)) return null;
  if (error.status === 404) return 'deleted';
  return error.code === 'conflict' ? 'closed' : null;
}

/** Полоса ошибки в форме. lastResult: чем кончилась последняя попытка, пока ввод не менялся. */
export function moneyBanner(
  kind: MoneyKind,
  { status, error }: MoneyState,
  lastResult?: MoneyState,
): MoneyBanner {
  const texts = TEXTS[kind];
  const leave: BannerAction = { label: OPEN, spoken: texts.leave, kind: 'leave' };

  if (status === 'sending' || status === 'done') return null;
  if (status === 'expired') return { text: texts.expired, action: leave };
  if (status === 'noResponse') {
    // Повтор с этим ключом сервер уже не примет, или повторять уже нечего.
    const conflict = error instanceof ApiError && error.code === 'idempotency_conflict';
    if (conflict || (error instanceof NotSentError && error.reason === 'gone')) {
      return { text: texts.recorded, action: leave };
    }
    return {
      text: kind === 'openingBalance' ? OPENING_NO_RESPONSE : NO_RESPONSE,
      action: { label: 'Повторить', kind: 'retry' },
    };
  }

  // Незавершённую операцию другого вида общее состояние не показывает, она есть только в ответе.
  if (lastResult?.status !== 'failed') return null;
  const reason = lastResult.error;
  if (!(reason instanceof NotSentError)) {
    const lost = kind === 'goalDeposit' ? refusedGoal(reason) : null;
    return { text: lost ? LOST_GOAL[lost] : texts.refused };
  }
  if (reason.pendingKind) {
    const { text, spoken, path } = PENDING[reason.pendingKind];
    return { text, action: { label: OPEN, spoken, kind: 'open', path } };
  }
  return { text: 'Операция не отправлена. Попробуйте ещё раз' };
}
