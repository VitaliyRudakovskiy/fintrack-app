import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { createCategory, type Category } from '@/api/categories';
import { invalidateAfter } from '@/api/invalidate';
import { queryKeys } from '@/api/keys';
import { CategoryForm } from '@/components/category/CategoryForm';
import { clearCreatedCategory, publishCreatedCategory } from '@/lib/createdCategory';
import { goBackOrHome } from '@/lib/navigation';

export default function NewCategoryScreen() {
  const { type } = useLocalSearchParams<{ type?: string }>();
  const queryClient = useQueryClient();

  // Прошлую категорию мог никто не забрать.
  useEffect(clearCreatedCategory, []);

  const close = (category: Category) => {
    queryClient.setQueryData<Category[]>(
      queryKeys.categories,
      (list) => list && [...list.filter(({ id }) => id !== category.id), category],
    );
    // Не ждать: ответы могут идти до двух минут.
    void invalidateAfter('category', queryClient);
    publishCreatedCategory(category);
    goBackOrHome();
  };

  return (
    <CategoryForm
      title="Новая категория"
      submitLabel="Создать категорию"
      initial={{
        name: '',
        type: type === 'income' ? 'income' : 'expense',
        icon: null,
        color: null,
      }}
      failedText="Не удалось создать категорию. Попробуйте ещё раз"
      unknownText="Нет ответа. Проверьте список категорий, прежде чем повторять"
      onSubmit={createCategory}
      onSaved={close}
    />
  );
}
