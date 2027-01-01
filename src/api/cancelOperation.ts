import { ApiError } from './client';
import { cancelSavingsSpend } from './savings';
import { deleteTransaction, type Transaction } from './transactions';

/**
 * Убирает записанную операцию и возвращает деньги туда, откуда они взяты.
 * gone — её уже успели отменить или удалить.
 */
export async function cancelOperation({
  id,
  source,
}: Pick<Transaction, 'id' | 'source'>): Promise<'done' | 'gone'> {
  try {
    await (source === 'savings_spend' ? cancelSavingsSpend(id) : deleteTransaction(id));
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404) throw error;
    return 'gone';
  }
  return 'done';
}
