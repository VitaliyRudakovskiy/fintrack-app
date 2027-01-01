import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { getCategories } from '@/api/categories';
import { queryKeys } from '@/api/keys';
import { getProfiles } from '@/api/profiles';
import { Chip, ChipRow } from '@/components/ui/Chip';
import { useOperationFilters } from '@/lib/operationFilters';

import { FilterSheet, TYPE_NAMES } from './FilterSheet';

/** Выбранные фильтры операций; любой чип открывает все сразу. */
export function FilterChips() {
  const { filters, setFilters } = useOperationFilters();
  const { type, categoryId, authorId } = filters;
  const [open, setOpen] = useState(false);

  const { data: categories, isFetching } = useQuery({
    queryKey: queryKeys.categories,
    queryFn: ({ signal }) => getCategories(signal),
  });
  const { data: profiles } = useQuery({
    queryKey: queryKeys.profiles,
    queryFn: ({ signal }) => getProfiles(signal),
  });
  const category = categories?.find(({ id }) => id === categoryId);
  const author = profiles?.find(({ id }) => id === authorId);

  // Категорию удалили. Пока список перечитывается, она могла быть просто новой.
  const isGone = categoryId !== null && categories !== undefined && !isFetching && !category;
  useEffect(() => {
    if (isGone) setFilters({ ...filters, categoryId: null });
  }, [isGone, filters, setFilters]);

  const show = () => setOpen(true);

  return (
    <View style={styles.row}>
      <ChipRow>
        <Chip
          showCaret
          label={type ? TYPE_NAMES[type] : 'Тип'}
          selected={type !== null}
          onPress={show}
        />
        <Chip
          showCaret
          label={category?.name ?? 'Категория'}
          selected={categoryId !== null}
          onPress={show}
        />
        <Chip showCaret label={author?.name ?? 'Кто'} selected={authorId !== null} onPress={show} />
      </ChipRow>
      <FilterSheet visible={open} onClose={() => setOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  // По 4 сверху и снизу добавляет сам ряд.
  row: {
    paddingTop: 4,
    paddingBottom: 6,
  },
});
