import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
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

  const queryClient = useQueryClient();
  const {
    data: categories,
    dataUpdatedAt,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: queryKeys.categories,
    queryFn: ({ signal }) => getCategories(signal),
  });
  const { data: profiles } = useQuery({
    queryKey: queryKeys.profiles,
    queryFn: ({ signal }) => getProfiles(signal),
  });
  const category = categories?.find(({ id }) => id === categoryId);
  const author = profiles?.find(({ id }) => id === authorId);

  // Категории нет в списке: её удалили, или она новее списка. Снять фильтр можно только по списку,
  // который запросили уже после выбора, иначе вместо одной категории открылись бы все.
  const checked = useRef<{ id: number; updates: number } | null>(null);
  useEffect(() => {
    if (categoryId === null) checked.current = null;
    if (categoryId === null || !categories) return;
    const updates = queryClient.getQueryState(queryKeys.categories)?.dataUpdateCount ?? 0;
    if (checked.current?.id !== categoryId) {
      checked.current = { id: categoryId, updates };
      // Уже идущий запрос мог начаться раньше выбора: refetch его отменит.
      if (!category) void refetch();
    } else if (!category && updates > checked.current.updates) {
      setFilters({ ...filters, categoryId: null });
    }
    // Новый список может быть равен прежнему: о нём скажут только время и конец запроса.
  }, [
    categories,
    category,
    categoryId,
    dataUpdatedAt,
    filters,
    isFetching,
    queryClient,
    refetch,
    setFilters,
  ]);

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
