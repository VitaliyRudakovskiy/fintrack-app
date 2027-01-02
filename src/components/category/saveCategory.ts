import type { QueryClient } from '@tanstack/react-query';

import { getCategories, updateCategory, type Category, type CategoryInput } from '@/api/categories';
import { ApiError } from '@/api/client';
import { queryKeys } from '@/api/keys';

/** По категории были операции: её тип сервер не меняет. */
export class TypeLockedError extends Error {}

export const isConflict = (error: unknown) =>
  error instanceof ApiError && error.code === 'conflict';

const nameOf = ({ name }: Pick<Category, 'name'>) => name.trim().toLowerCase();

/** Код conflict у сервера общий для занятого названия и запрета смены типа: различает их список. */
async function explain(
  conflict: unknown,
  client: QueryClient,
  id: number,
  input: CategoryInput,
): Promise<unknown> {
  const queryKey = queryKeys.categories;
  try {
    // Идущий запрос мог начаться раньше, чем тёзку создали.
    await client.cancelQueries({ queryKey });
    const list = await client.fetchQuery({
      queryKey,
      queryFn: ({ signal }) => getCategories(signal),
      staleTime: 0,
    });
    const taken = list.some(
      (other) => other.id !== id && other.type === input.type && nameOf(other) === nameOf(input),
    );
    return taken ? conflict : new TypeLockedError();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return error;
    // Сервер отказал, а причина осталась неизвестной. «Нет ответа» здесь было бы неправдой.
    return new Error('Unexplained conflict');
  }
}

/** PUT категории. Отклоняется с TypeLockedError, если дело в типе. */
export async function saveCategory(
  client: QueryClient,
  { id, type }: Category,
  input: CategoryInput,
): Promise<Category> {
  try {
    return await updateCategory(id, input);
  } catch (error) {
    throw isConflict(error) && input.type !== type
      ? await explain(error, client, id, input)
      : error;
  }
}
