import type { Category, TransactionType } from '@/api/categories';

/** Категории одного типа, частые первыми; при равной частоте остаётся порядок API. */
export function orderCategories(
  categories: Category[],
  type: TransactionType,
  /** id категории и число операций с ней. */
  counts: ReadonlyMap<number, number>,
): Category[] {
  const count = ({ id }: Category) => counts.get(id) ?? 0;
  return categories
    .filter((category) => category.type === type)
    .sort((left, right) => count(right) - count(left));
}

/** Первые count категорий; выбранная, если не попала в них, встаёт на последнее место. */
export function visibleTiles<T extends { id: number }>(
  categories: readonly T[],
  selectedId: number | null,
  count: number,
): T[] {
  if (count <= 0) return [];
  const tiles = categories.slice(0, count);
  const hidden = categories.slice(count).find(({ id }) => id === selectedId);
  return hidden ? [...tiles.slice(0, -1), hidden] : tiles;
}
