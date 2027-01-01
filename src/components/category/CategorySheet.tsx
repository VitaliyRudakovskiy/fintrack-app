import { useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import type { TransactionType } from '@/api/categories';
import { queryKeys } from '@/api/keys';
import { useOrderedCategories } from '@/api/useOrderedCategories';
import { useRetry } from '@/api/useRetry';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { LoadError } from '@/components/ui/LoadError';
import { SkeletonRows } from '@/components/ui/Skeleton';

import { CategoryList } from './CategoryList';

type CategorySheetProps = {
  type: TransactionType;
  value: number | null;
  onSelect: (id: number) => void;
  visible: boolean;
  onClose: () => void;
  footer?: ReactNode;
};

/** Все категории одного типа. Выбор закрывает панель. */
export function CategorySheet({
  type,
  value,
  onSelect,
  visible,
  onClose,
  footer,
}: CategorySheetProps) {
  const queryClient = useQueryClient();
  // Здесь, а не в содержимом: порядок берётся вместе с плитками и совпадает с ними.
  const { categories, isPending } = useOrderedCategories(type);
  const { retrying, retry } = useRetry(() =>
    queryClient.refetchQueries({ queryKey: queryKeys.categories }),
  );

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Категория" footer={footer}>
      {categories ? (
        <CategoryList
          categories={categories}
          value={value}
          onSelect={(id) => {
            onSelect(id);
            onClose();
          }}
        />
      ) : isPending && !retrying ? (
        <SkeletonRows count={6} rowHeight={56} />
      ) : (
        <LoadError variant="inline" retrying={retrying} onRetry={retry} />
      )}
    </BottomSheet>
  );
}
