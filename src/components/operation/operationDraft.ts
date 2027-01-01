import type { TransactionType } from '@/api/categories';
import type { ISODate } from '@/lib/dates';
import { toAmountText } from '@/lib/money';
import type { PendingOperation } from '@/lib/pendingOperationStorage';

export type Draft = {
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
export type FormOperation = Extract<PendingOperation, { kind: 'transaction' }>;
export type FormBody = FormOperation['body'];

export type DraftAction =
  | { set: 'amount'; text: string }
  | { set: 'type'; type: TransactionType }
  | { set: 'category'; type: TransactionType; id: number }
  | { set: 'date'; date: ISODate | null }
  | { set: 'note'; note: string }
  /** Показать операцию, которую отправлял не этот экран. */
  | { set: 'operation'; operation: FormOperation };

export function initialDraft({ type }: { type?: string }): Draft {
  return {
    type: type === 'income' ? 'income' : 'expense',
    amountText: '',
    pickedDate: null,
    note: '',
    categoryByType: { expense: null, income: null },
  };
}

export function draftReducer(draft: Draft, action: DraftAction): Draft {
  switch (action.set) {
    case 'amount':
      return { ...draft, amountText: action.text };
    case 'type':
      return { ...draft, type: action.type };
    case 'category':
      return { ...draft, categoryByType: { ...draft.categoryByType, [action.type]: action.id } };
    case 'date':
      return { ...draft, pickedDate: action.date };
    case 'note':
      return { ...draft, note: action.note };
    case 'operation': {
      const { amount_cents, type, category_id, date, note = '' } = action.operation.body;
      return {
        type,
        amountText: toAmountText(amount_cents),
        pickedDate: date,
        note,
        categoryByType: { ...draft.categoryByType, [type]: category_id },
      };
    }
  }
}

/** false: операция не та, что отправил этот экран, и его ввод к ней не относится. */
export function isSameBody(sent: FormBody | null, body: FormBody): boolean {
  return (
    sent !== null &&
    sent.type === body.type &&
    sent.amount_cents === body.amount_cents &&
    sent.category_id === body.category_id &&
    sent.date === body.date &&
    sent.note === body.note
  );
}
