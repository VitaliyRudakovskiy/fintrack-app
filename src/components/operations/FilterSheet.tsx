import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { getCategories, type Category, type TransactionType } from '@/api/categories';
import { queryKeys } from '@/api/keys';
import { getProfiles } from '@/api/profiles';
import { useRetry } from '@/api/useRetry';
import { CategoryList } from '@/components/category/CategoryList';
import { AppText } from '@/components/ui/AppText';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { ListRow } from '@/components/ui/ListRow';
import { LoadError } from '@/components/ui/LoadError';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { NO_FILTERS, useOperationFilters } from '@/lib/operationFilters';
import { useButtonBasis } from '@/lib/useFontScale';
import { spacing } from '@/theme/layout';

export const TYPE_NAMES = {
  expense: 'Расходы',
  income: 'Доходы',
} as const satisfies Record<TransactionType, string>;
const TYPES = ['expense', 'income'] as const;
const ANY = 'Любая';

type FilterSheetProps = { visible: boolean; onClose: () => void };

/** Фильтры операций. Список меняет только «Показать». */
export function FilterSheet({ visible, onClose }: FilterSheetProps) {
  const { filters, setFilters } = useOperationFilters();
  const [draft, setDraft] = useState(filters);
  /** Вместо фильтров открыт список категорий. */
  const [picking, setPicking] = useState(false);

  // Сброс при открытии, а не при закрытии: уезжающая панель не меняется на глазах.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setDraft(filters);
      setPicking(false);
    }
  }

  const categories = useQuery({
    queryKey: queryKeys.categories,
    queryFn: ({ signal }) => getCategories(signal),
  });
  const profiles = useQuery({
    queryKey: queryKeys.profiles,
    queryFn: ({ signal }) => getProfiles(signal),
  });
  const { retrying, retry } = useRetry(() =>
    Promise.all([
      categories.data ? null : categories.refetch(),
      profiles.data ? null : profiles.refetch(),
    ]),
  );
  const failed =
    retrying || (categories.isError && !categories.data) || (profiles.isError && !profiles.data);

  const button = [styles.button, { flexBasis: useButtonBasis() }];
  const category = categories.data?.find(({ id }) => id === draft.categoryId);

  const selectType = (type: TransactionType | null) =>
    setDraft({
      ...draft,
      type,
      categoryId: type === null || category?.type === type ? draft.categoryId : null,
    });
  const selectCategory = (categoryId: number | null) => {
    setDraft({ ...draft, categoryId });
    setPicking(false);
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={picking ? () => setPicking(false) : onClose}
      title={picking ? 'Категория' : 'Фильтры'}
      footer={
        picking ? undefined : (
          <View style={styles.footer}>
            <View style={button}>
              <Button
                title="Сбросить"
                variant="soft"
                fullWidth
                onPress={() => setDraft(NO_FILTERS)}
              />
            </View>
            <View style={button}>
              <Button
                title="Показать"
                fullWidth
                onPress={() => {
                  setFilters(draft);
                  onClose();
                }}
              />
            </View>
          </View>
        )
      }
    >
      <View style={styles.content}>
        {failed ? <LoadError variant="inline" retrying={retrying} onRetry={retry} /> : null}
        {picking ? (
          categories.data ? (
            <Categories
              all={categories.data}
              type={draft.type}
              value={draft.categoryId}
              onSelect={selectCategory}
            />
          ) : failed ? null : (
            <SkeletonRows count={6} rowHeight={56} />
          )
        ) : (
          <>
            <Group title="Тип">
              <Chip label="Все" selected={draft.type === null} onPress={() => selectType(null)} />
              {TYPES.map((type) => (
                <Chip
                  key={type}
                  label={TYPE_NAMES[type]}
                  selected={draft.type === type}
                  onPress={() => selectType(type)}
                />
              ))}
            </Group>
            <Group title="Кто записал">
              <Chip
                label="Оба"
                selected={draft.authorId === null}
                onPress={() => setDraft({ ...draft, authorId: null })}
              />
              {profiles.data?.map(({ id, name }) => (
                <Chip
                  key={id}
                  label={name}
                  selected={draft.authorId === id}
                  onPress={() => setDraft({ ...draft, authorId: id })}
                />
              ))}
            </Group>
            <ListRow
              icon="tag"
              title="Категория"
              value={draft.categoryId === null ? ANY : category?.name}
              trailing="chevron"
              onPress={() => setPicking(true)}
            />
          </>
        )}
      </View>
    </BottomSheet>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <AppText variant="captionStrong" color="ink-2">
        {title}
      </AppText>
      <View style={styles.chips}>{children}</View>
    </View>
  );
}

type CategoriesProps = {
  all: Category[];
  type: TransactionType | null;
  value: number | null;
  onSelect: (id: number | null) => void;
};

function Categories({ all, type, value, onSelect }: CategoriesProps) {
  const shown = (type ? [type] : TYPES).flatMap((each) =>
    all.filter((category) => category.type === each),
  );
  const repeats = (name: string) => shown.filter((category) => category.name === name).length > 1;

  return (
    <View>
      <ListRow
        icon="tag"
        title={ANY}
        trailing={value === null ? 'check' : 'none'}
        onPress={() => onSelect(null)}
      />
      <CategoryList
        categories={shown}
        value={value}
        onSelect={onSelect}
        hint={({ name, type: own }) => (repeats(name) ? TYPE_NAMES[own] : undefined)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing['space-16'],
  },
  group: {
    gap: spacing['space-8'],
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing['space-8'],
  },
  footer: {
    flexDirection: 'row',
    // При крупном шрифте кнопки встают одна под другой.
    flexWrap: 'wrap',
    gap: 10,
  },
  button: {
    flexGrow: 1,
  },
});
