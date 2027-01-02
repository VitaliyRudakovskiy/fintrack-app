import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { getCategories } from '@/api/categories';
import { queryKeys } from '@/api/keys';
import { getProfiles } from '@/api/profiles';
import type { Transaction } from '@/api/transactions';
import { useMe } from '@/api/useMe';
import { AmountText } from '@/components/ui/AmountText';
import { AppText } from '@/components/ui/AppText';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Icon } from '@/components/ui/Icon';
import { formatFullDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { genitiveName } from '@/lib/names';
import { spokenProps } from '@/lib/spokenProps';
import { spokenTextProps } from '@/lib/spokenText';
import { categoryColor } from '@/theme/category-color';
import { radius, spacing, touchTarget } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { deleteConfirmText } from './deleteConfirmText';
import { useDeleteOperation } from './useDeleteOperation';

const PLATE_SIZE = 52;
const ICON_SIZE = 26;
const GAP = 14;

type OperationSheetProps = { operation: Transaction | null; onClose: () => void };

/** Все данные операции и её удаление. */
export function OperationSheet({ operation, onClose }: OperationSheetProps) {
  // Пока панель уезжает, операция в ней прежняя.
  const [shown, setShown] = useState(operation);
  if (operation && operation !== shown) setShown(operation);

  return shown ? <Sheet operation={shown} visible={operation !== null} onClose={onClose} /> : null;
}

type SheetProps = { operation: Transaction; visible: boolean; onClose: () => void };

function Sheet({ operation, visible, onClose }: SheetProps) {
  const { colors, scheme } = useTheme();
  const { data: categories } = useQuery({
    queryKey: queryKeys.categories,
    queryFn: ({ signal }) => getCategories(signal),
  });
  const { data: profiles } = useQuery({
    queryKey: queryKeys.profiles,
    queryFn: ({ signal }) => getProfiles(signal),
  });
  const { data: me } = useMe();

  const [asking, setAsking] = useState(false);
  const { remove, deleting, error, clearError } = useDeleteOperation(operation, () => {
    setAsking(false);
    onClose();
  });
  const close = () => {
    if (!deleting) onClose();
  };
  // При открытии, а не при закрытии: панель уезжает со своим содержимым.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      clearError();
      // Панель могла закрыться мимо окна, например при уходе с экрана.
      setAsking(false);
    }
  }

  const { amount_cents: cents, type, source, date, note } = operation;
  const income = type === 'income';
  const category = categories?.find(({ id }) => id === operation.category_id);
  const own = me?.id === operation.author_id;
  const author = profiles?.find(({ id }) => id === operation.author_id)?.name.trim();
  const place =
    source === 'savings_spend' ? 'Общая копилка' : own ? 'Мой баланс' : author && balanceOf(author);

  let footer: ReactNode;
  if (own) {
    const effect = income ? 'спишутся с вашего баланса' : 'вернутся на ваш баланс';
    const note =
      source === 'savings_spend'
        ? `${formatMoney(cents)} вернутся в копилку, ваш баланс не изменится.`
        : `${formatMoney(cents)} ${effect}. Изменить операцию нельзя: удалите её и запишите новую.`;
    footer = (
      <View style={styles.content}>
        <AppText {...spokenTextProps(note)} variant="caption" color="ink-3">
          {note}
        </AppText>
        {error ? <ErrorBanner message={error} /> : null}
        <Button
          title="Удалить операцию"
          variant="danger"
          fullWidth
          loading={deleting}
          onPress={() => void remove()}
        />
      </View>
    );
  } else if (me && author) {
    // Чужую операцию одним случайным нажатием не удалить.
    footer = (
      <Button
        title="Удалить операцию"
        variant="danger"
        fullWidth
        onPress={() => {
          clearError();
          setAsking(true);
        }}
      />
    );
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      title={category?.name ?? 'Операция'}
      footer={footer}
    >
      <View style={styles.content}>
        <View style={styles.amount}>
          <View
            style={[
              styles.plate,
              {
                backgroundColor: category?.color
                  ? categoryColor(category.color, scheme)
                  : colors['cat-other'],
              },
            ]}
          >
            <Icon name={category?.icon} size={ICON_SIZE} color="surface" filled />
          </View>
          <View style={styles.sum}>
            <AmountText
              variant="titleLarge"
              cents={income ? cents : -cents}
              sign
              color={income ? 'income' : 'ink'}
            />
          </View>
        </View>
        <View>
          <Row label="Дата" value={formatFullDate(date)} />
          {/* Пока профиль не загружен, свою операцию от чужой не отличить. */}
          {me ? (
            <>
              <Row label="Кто записал" value={own ? 'Вы' : author} />
              <Row label={income ? 'Куда' : 'Откуда'} value={place} />
            </>
          ) : null}
          <Row label="Заметка" value={note.trim()} />
        </View>
      </View>
      {/* Внутри панели: снаружи окно оказалось бы под ней. */}
      <ConfirmDialog
        {...deleteConfirmText(operation, author ?? '', category?.name)}
        visible={asking}
        confirmLabel="Удалить"
        confirmVariant="danger"
        cancelLabel="Оставить"
        onConfirm={remove}
        onCancel={() => setAsking(false)}
        loading={deleting}
        error={error}
      />
    </BottomSheet>
  );
}

function balanceOf(name: string): string {
  const genitive = genitiveName(name);
  return genitive ? `Баланс ${genitive}` : `Баланс: ${name}`;
}

/** Без значения строки нет. */
function Row({ label, value }: { label: string; value: string | undefined }) {
  const { colors } = useTheme();
  if (!value) return null;
  return (
    <View {...spokenProps(`${label}, ${value}`)} style={[styles.row, { borderColor: colors.line }]}>
      <AppText variant="bodyText" color="ink-2">
        {label}
      </AppText>
      <View style={styles.value}>
        <AppText variant="rowAmount" align="right">
          {value}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: GAP,
  },
  amount: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GAP,
  },
  plate: {
    width: PLATE_SIZE,
    height: PLATE_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius['r-button'],
  },
  sum: {
    flex: 1,
    minWidth: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-12'],
    minHeight: touchTarget,
    paddingVertical: spacing['space-8'],
    borderBottomWidth: 1,
  },
  value: {
    flex: 1,
    minWidth: 0,
  },
});
