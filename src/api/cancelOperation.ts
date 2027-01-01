import { ApiError } from './client';
import { cancelSavingsSpend } from './savings';
import { deleteTransaction, type Transaction } from './transactions';

/** Убирает записанную операцию и возвращает деньги туда, откуда они взяты. */
export async function cancelOperation({
  id,
  source,
}: Pick<Transaction, 'id' | 'source'>): Promise<void> {
  try {
    await (source === 'savings_spend' ? cancelSavingsSpend(id) : deleteTransaction(id));
  } catch (error) {
    // Операции уже нет: её успели отменить или удалить.
    if (!(error instanceof ApiError) || error.status !== 404) throw error;
  }
}
