import type { TransactionType } from '@/api/categories';
import { toAmountText } from '@/lib/money';
import type { PendingOperation } from '@/lib/pendingOperationStorage';

export type Draft = {
  type: TransactionType;
  /** Текст в формате applyKey. */
  amountText: string;
  /** У каждого типа свои категории: при возврате к типу его выбор на месте. */
  categoryByType: Record<TransactionType, number | null>;
};

/** Операции, которые показывает эта форма. */
export type FormOperation = Extract<PendingOperation, { kind: 'transaction' }>;

export type DraftAction =
  | { set: 'amount'; text: string }
  | { set: 'type'; type: TransactionType }
  | { set: 'category'; type: TransactionType; id: number }
  /** Показать операцию, которую отправлял не этот экран. */
  | { set: 'operation'; operation: FormOperation };

export function initialDraft({ type }: { type?: string }): Draft {
  return {
    type: type === 'income' ? 'income' : 'expense',
    amountText: '',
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
    case 'operation': {
      const { amount_cents, type, category_id } = action.operation.body;
      return {
        type,
        amountText: toAmountText(amount_cents),
        categoryByType: { ...draft.categoryByType, [type]: category_id },
      };
    }
  }
}
