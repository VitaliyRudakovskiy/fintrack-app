import type { Goal } from '@/api/goals';
import type { LostGoal } from '@/components/operation/moneyFormState';
import { parseGoalId } from '@/lib/goals';
import { parseMoney, toAmountText } from '@/lib/money';
import type { PendingOperation } from '@/lib/pendingOperationStorage';

/** Копилка или номер цели; null: цель пропала, и куда пополнять, человек выберет сам. */
export type Recipient = 'savings' | number | null;

type SavingsDeposit = Extract<PendingOperation, { kind: 'savingsDeposit' }>;
type GoalDeposit = Extract<PendingOperation, { kind: 'goalDeposit' }>;
/** Операции, которые показывает эта форма. */
export type DepositOperation = SavingsDeposit | GoalDeposit;
export type DepositInput =
  Pick<SavingsDeposit, 'kind' | 'body'> | Pick<GoalDeposit, 'kind' | 'goalId' | 'body'>;

const recipientOf = (input: DepositInput) =>
  input.kind === 'goalDeposit' ? input.goalId : 'savings';

export type DepositDraft = {
  recipient: Recipient;
  /** Почему recipient пропал. */
  lost: LostGoal | null;
  /** Текст в формате applyKey. */
  amountText: string;
  /** Как введено, с пробелами по краям. */
  note: string;
};

export type DepositAction =
  | { set: 'recipient'; recipient: 'savings' | number }
  | { set: 'lost'; lost: LostGoal }
  | { set: 'amount'; text: string }
  | { set: 'note'; note: string }
  /** Показать операцию, которую отправлял не этот экран. */
  | { set: 'operation'; operation: DepositOperation };

/** Из адреса. amount в копейках: «5000» это 50,00. */
export type DepositParams = { goalId?: string; amount?: string };

/** Девять цифр рублей и две копеек: больше в поле не набрать. */
const AMOUNT = /^[1-9]\d{0,10}$/;

/** Неверные значения пропускаются. */
export function initialDeposit({ goalId = '', amount = '' }: DepositParams): DepositDraft {
  return {
    recipient: parseGoalId(goalId) ?? 'savings',
    lost: null,
    amountText: AMOUNT.test(amount) ? toAmountText(Number(amount)) : '',
    note: '',
  };
}

export function depositReducer(draft: DepositDraft, action: DepositAction): DepositDraft {
  switch (action.set) {
    case 'recipient':
      return { ...draft, recipient: action.recipient, lost: null };
    case 'lost':
      return { ...draft, recipient: null, lost: action.lost };
    case 'amount':
      return { ...draft, amountText: action.text };
    case 'note':
      return { ...draft, note: action.note };
    case 'operation': {
      const { operation } = action;
      return {
        recipient: recipientOf(operation),
        lost: null,
        amountText: toAmountText(operation.body.amount_cents),
        note: operation.body.note ?? '',
      };
    }
  }
}

/** null: отправлять нечего или некуда. */
export function depositInput({ recipient, amountText, note }: DepositDraft): DepositInput | null {
  const amount_cents = parseMoney(amountText);
  if (!amount_cents || recipient === null) return null;
  const text = note.trim();
  const body = { amount_cents, ...(text ? { note: text } : null) };
  return recipient === 'savings'
    ? { kind: 'savingsDeposit', body }
    : { kind: 'goalDeposit', goalId: recipient, body };
}

/** false: операция не та, что введена на экране. */
export function isShown(draft: DepositDraft, operation: DepositInput): boolean {
  const input = depositInput(draft);
  return (
    input !== null &&
    recipientOf(input) === recipientOf(operation) &&
    input.body.amount_cents === operation.body.amount_cents &&
    input.body.note === operation.body.note
  );
}

/**
 * Почему выбранную цель пополнить нельзя. fresh: список загружен только что. Прежний о новой цели
 * ещё не знает, а закрытая заново не откроется.
 */
export function lostGoal(
  recipient: Recipient,
  goals: readonly Goal[] | undefined,
  fresh: boolean,
): LostGoal | null {
  if (typeof recipient !== 'number' || !goals) return null;
  const goal = goals.find(({ id }) => id === recipient);
  if (goal) return goal.status === 'archived' ? 'closed' : null;
  return fresh ? 'deleted' : null;
}
