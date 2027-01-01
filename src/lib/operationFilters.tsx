import { createContext, use, useCallback, useMemo, useState, type ReactNode } from 'react';

import type { TransactionType } from '@/api/categories';
import type { TransactionFilters } from '@/api/transactions';

/** null: фильтра нет. */
export type OperationFilters = {
  type: TransactionType | null;
  categoryId: number | null;
  authorId: number | null;
};

type FiltersValue = {
  filters: OperationFilters;
  /** Заменяет все фильтры сразу. */
  setFilters: (next: OperationFilters) => void;
  reset: () => void;
};

export const NO_FILTERS: OperationFilters = { type: null, categoryId: null, authorId: null };

const FiltersContext = createContext<FiltersValue | null>(null);

/** Фильтры операций: живут, пока открыты разделы. */
export function OperationFiltersProvider({ children }: { children: ReactNode }) {
  const [filters, setFilters] = useState(NO_FILTERS);
  const reset = useCallback(() => setFilters(NO_FILTERS), []);
  const value = useMemo(() => ({ filters, setFilters, reset }), [filters, reset]);

  return <FiltersContext value={value}>{children}</FiltersContext>;
}

export function useOperationFilters(): FiltersValue {
  const value = use(FiltersContext);
  if (!value) {
    throw new Error('useOperationFilters вызван вне OperationFiltersProvider');
  }
  return value;
}

/** Параметры запроса; незаданных в нём нет, и ключ без фильтров прежний. */
export function filterQuery({
  type,
  categoryId,
  authorId,
}: OperationFilters): Pick<TransactionFilters, 'type' | 'category_id' | 'author_id'> {
  return {
    ...(type === null ? null : { type }),
    ...(categoryId === null ? null : { category_id: categoryId }),
    ...(authorId === null ? null : { author_id: authorId }),
  };
}
