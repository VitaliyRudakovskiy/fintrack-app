import { memo } from 'react';

import type { Category } from '@/api/categories';
import type { ProfileSummary } from '@/api/profiles';
import type { Transaction } from '@/api/transactions';
import { TransactionRow } from '@/components/ui/TransactionRow';

type OperationRowProps = {
  operation: Transaction;
  category: Category | undefined;
  author: ProfileSummary | undefined;
  subtitle: string | undefined;
  /** Постоянная функция: иначе перерисуются все строки. */
  onOpen: (operation: Transaction) => void;
};

/** Строка операции, по нажатию открывает её данные. */
export const OperationRow = memo(function OperationRow({
  operation,
  category,
  author,
  subtitle,
  onOpen,
}: OperationRowProps) {
  return (
    <TransactionRow
      // Партнёр мог добавить категорию уже после загрузки списка категорий.
      categoryName={category?.name ?? 'Категория'}
      icon={category?.icon ?? null}
      color={category?.color ?? null}
      subtitle={subtitle}
      amountCents={operation.amount_cents}
      type={operation.type}
      authorName={author?.name ?? ''}
      authorColor={author?.color ?? ''}
      onPress={() => onOpen(operation)}
    />
  );
});
