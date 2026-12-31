import { request } from './client';

export type TransactionType = 'income' | 'expense';

/** Все поля обязательны: PUT заменяет категорию целиком и очистил бы пропущенные. */
export type CategoryInput = {
  name: string;
  type: TransactionType;
  icon: string | null;
  color: string | null;
};

export type Category = CategoryInput & { id: number; created_at: string; updated_at: string };

export function getCategories(signal?: AbortSignal): Promise<Category[]> {
  return request<Category[]>('GET', '/categories', { signal });
}

export function createCategory(input: CategoryInput): Promise<Category> {
  return request<Category>('POST', '/categories', { body: input });
}

export function updateCategory(id: number, input: CategoryInput): Promise<Category> {
  return request<Category>('PUT', `/categories/${id}`, { body: input });
}

export function deleteCategory(id: number): Promise<void> {
  return request('DELETE', `/categories/${id}`);
}
