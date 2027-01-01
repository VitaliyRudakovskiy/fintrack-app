import type { TransactionType } from '@/api/categories';
import type { ISODate } from '@/lib/dates';
import { toAmountText } from '@/lib/money';
import type { PendingOperation } from '@/lib/pendingOperationStorage';

/** Чьи деньги: личный баланс или общая копилка. */
export type Source = 'personal' | 'savings';

export type Draft = {
  source: Source;
  /** Из копилки только расход. */
  type: TransactionType;
  /** Текст в формате applyKey. */
  amountText: string;
  /** null: сегодня, меняется вместе с календарём. */
  pickedDate: ISODate | null;
  /** Как введено, с пробелами по краям. */
  note: string;
  /** У каждого типа свои категории: при возврате к типу его выбор на месте. */
  categoryByType: Record<TransactionType, number | null>;
};

/** Операции, которые показывает эта форма. */
export type FormOperation = Extract<PendingOperation, { kind: 'transaction' | 'savingsSpend' }>;
type Input<K extends FormOperation['kind']> = Pick<
  Extract<FormOperation, { kind: K }>,
  'kind' | 'body'
>;
export type FormInput = Input<'transaction'> | Input<'savingsSpend'>;

export type DraftAction =
  | { set: 'amount'; text: string }
  | { set: 'type'; type: TransactionType }
  | { set: 'source'; source: Source }
  | { set: 'category'; type: TransactionType; id: number }
  | { set: 'date'; date: ISODate | null }
  | { set: 'note'; note: string }
  /** Показать операцию, которую отправлял не этот экран. */
  | { set: 'operation'; operation: FormOperation };

type Params = { source?: string; type?: string };

export function initialDraft({ source, type }: Params): Draft {
  const savings = source === 'savings';
  return {
    source: savings ? 'savings' : 'personal',
    type: type === 'income' && !savings ? 'income' : 'expense',
    amountText: '',
    pickedDate: null,
    note: '',
    categoryByType: { expense: null, income: null },
  };
}

const typeOf = (input: FormInput): TransactionType =>
  input.kind === 'transaction' ? input.body.type : 'expense';

export function draftReducer(draft: Draft, action: DraftAction): Draft {
  switch (action.set) {
    case 'amount':
      return { ...draft, amountText: action.text };
    case 'type':
      return draft.source === 'savings' ? draft : { ...draft, type: action.type };
    case 'source':
      return { ...draft, source: action.source, type: 'expense' };
    case 'category':
      return { ...draft, categoryByType: { ...draft.categoryByType, [action.type]: action.id } };
    case 'date':
      return { ...draft, pickedDate: action.date };
    case 'note':
      return { ...draft, note: action.note };
    case 'operation': {
      const { kind, body } = action.operation;
      const type = typeOf(action.operation);
      return {
        source: kind === 'savingsSpend' ? 'savings' : 'personal',
        type,
        amountText: toAmountText(body.amount_cents),
        pickedDate: body.date,
        note: body.note ?? '',
        categoryByType: { ...draft.categoryByType, [type]: body.category_id },
      };
    }
  }
}

/** false: операция не та, что отправил этот экран, и его ввод к ней не относится. */
export function isSameInput(sent: FormInput | null, operation: FormInput): boolean {
  return (
    sent !== null &&
    sent.kind === operation.kind &&
    typeOf(sent) === typeOf(operation) &&
    sent.body.amount_cents === operation.body.amount_cents &&
    sent.body.category_id === operation.body.category_id &&
    sent.body.date === operation.body.date &&
    sent.body.note === operation.body.note
  );
}
