import { useQueryClient } from '@tanstack/react-query';
import { useReducer, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { queryKeys } from '@/api/keys';
import { useMe } from '@/api/useMe';
import { useOrderedCategories } from '@/api/useOrderedCategories';
import { useRetry } from '@/api/useRetry';
import { CategorySheet } from '@/components/category/CategorySheet';
import { AmountText } from '@/components/ui/AmountText';
import { BalanceChange } from '@/components/ui/BalanceChange';
import { CategoryTile, TileGrid } from '@/components/ui/CategoryTile';
import { Chip } from '@/components/ui/Chip';
import { LoadError } from '@/components/ui/LoadError';
import { NoteInput } from '@/components/ui/NoteInput';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Skeleton } from '@/components/ui/Skeleton';
import { visibleTiles } from '@/lib/categoryOrder';
import { useCreatedCategory } from '@/lib/createdCategory';
import { formatDayShort, today as minskToday } from '@/lib/dates';
import { parseMoney } from '@/lib/money';
import { useToday } from '@/lib/useToday';
import { radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { DateSheet } from './DateSheet';
import { MoneyFormLayout } from './MoneyFormLayout';
import { NoCategories } from './NoCategories';
import {
  draftReducer,
  initialDraft,
  isSameBody,
  type DraftAction,
  type FormBody,
} from './operationDraft';
import { useBlurOnKeyboardHide } from './useBlurOnKeyboardHide';
import { useMoneyForm } from './useMoneyForm';

const TILES = 7;
const TILE_HEIGHT = 70;
const GAP = 10;
const TYPES = [
  { value: 'expense', label: 'Расход' },
  { value: 'income', label: 'Доход' },
] as const;
const RECORD = { expense: 'Записать расход', income: 'Записать доход' } as const;

type OperationFormProps = {
  /** Из адреса; действует только при открытии. */
  type?: string;
};

/** Запись расхода или дохода. */
export function OperationForm({ type: initialType }: OperationFormProps) {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const [draft, dispatch] = useReducer(draftReducer, { type: initialType }, initialDraft);
  const { type, amountText } = draft;
  const { data: me, isError: meFailed, refetch: refetchMe } = useMe();
  const { categories, isPending, isError: categoriesFailed } = useOrderedCategories(type);
  const form = useMoneyForm('transaction', me?.id ?? null);
  const reloadCategories = () => queryClient.refetchQueries({ queryKey: queryKeys.categories });
  const { retrying, retry } = useRetry(() =>
    Promise.all([me ? null : refetchMe(), categories ? null : reloadCategories()]),
  );

  const today = useToday();
  const [sheet, setSheet] = useState<'date' | 'category' | null>(null);
  const closeSheet = () => setSheet(null);
  const [noteFocused, setNoteFocused] = useState(false);
  useBlurOnKeyboardHide(noteFocused);
  const [sent, setSent] = useState<FormBody | null>(null);
  const [restoredKey, setRestoredKey] = useState<string>();

  const { restored } = form;
  if (restored?.kind === 'transaction' && restored.key !== restoredKey) {
    setRestoredKey(restored.key);
    // Свой ввод не трогать: «сегодня» в нём должно остаться сегодняшним днём.
    if (!isSameBody(sent, restored.body)) dispatch({ set: 'operation', operation: restored });
  }

  const change = (action: DraftAction) => {
    // Панель могла остаться открытой, когда форма заперлась.
    if (form.locked) return;
    dispatch(action);
    form.clearRefusal();
  };

  useCreatedCategory((created) => {
    // Тип на том экране могли сменить, а эту операцию человек начал с другим.
    if (created.type === type) change({ set: 'category', type, id: created.id });
  });

  const cents = parseMoney(amountText) ?? 0;
  const categoryId = draft.categoryByType[type];
  // Категорию могли удалить, пока форма открыта.
  const category = categories?.find(({ id }) => id === categoryId);
  const failed = retrying || (meFailed && !me) || (categoriesFailed && !categories);

  const record = async () => {
    if (!category) return;
    const note = draft.note.trim();
    const body: FormBody = {
      amount_cents: cents,
      type,
      category_id: category.id,
      // Не today: экран мог ещё не заметить полночь.
      date: draft.pickedDate ?? minskToday(new Date()),
      ...(note ? { note } : null),
    };
    setSent(body);
    const { status } = await form.send({ body });
    if (status === 'failed') void reloadCategories();
  };

  const { operation } = form;
  const sentDate = operation?.kind === 'transaction' ? operation.body.date : null;
  const date = sentDate ?? draft.pickedDate ?? today;

  return (
    <MoneyFormLayout
      topColor="personal"
      top={
        <View style={[styles.top, { backgroundColor: colors.personal }]}>
          <ScreenHeader left="close" color="on-personal" leftDisabled={form.closeBlocked}>
            <View style={styles.types}>
              <SegmentedControl
                variant="personal"
                options={TYPES}
                value={type}
                onChange={(next) => change({ set: 'type', type: next })}
                disabled={form.locked}
              />
            </View>
          </ScreenHeader>
          <View style={styles.amount}>
            <AmountText
              variant="amountInput"
              color="on-personal"
              align="center"
              text={amountText}
            />
            <BalanceChange
              variant="inline"
              tone="personal"
              label="Мой баланс"
              fromCents={me?.balance_cents}
              toCents={
                me && form.showsNext
                  ? me.balance_cents + (type === 'income' ? cents : -cents)
                  : undefined
              }
            />
          </View>
        </View>
      }
      error={
        failed ? <LoadError variant="inline" retrying={retrying} onRetry={retry} /> : undefined
      }
      banner={form.banner}
      keypad={
        noteFocused
          ? undefined
          : {
              value: amountText,
              onChange: (text) => change({ set: 'amount', text }),
              disabled: form.locked || sheet !== null,
            }
      }
      button={{
        title:
          categories?.length === 0 || (cents > 0 && (category || form.locked))
            ? RECORD[type]
            : cents === 0
              ? 'Введите сумму'
              : 'Выберите категорию',
        onPress: () => void record(),
        loading: form.sending,
        disabled: !form.sending && (form.locked || cents === 0 || !category || !me),
      }}
    >
      <View style={styles.content}>
        {isPending ? (
          <TileGrid>
            {Array.from({ length: TILES + 1 }, (_, index) => (
              <Skeleton key={index} height={TILE_HEIGHT} radius={radius['r-button']} />
            ))}
          </TileGrid>
        ) : categories?.length === 0 && !form.locked ? (
          <NoCategories type={type} />
        ) : categories ? (
          <TileGrid>
            {visibleTiles(categories, categoryId, TILES).map(({ id, name, icon, color }) => (
              <CategoryTile
                key={id}
                name={name}
                icon={icon}
                color={color}
                selected={id === categoryId}
                disabled={form.locked}
                onPress={() => change({ set: 'category', type, id })}
              />
            ))}
            <CategoryTile
              name="Все"
              icon="squares-four"
              color={colors.ink}
              disabled={form.locked}
              onPress={() => setSheet('category')}
            />
          </TileGrid>
        ) : null}
        <View style={styles.details}>
          <Chip
            leftIcon="calendar-blank"
            label={formatDayShort(date, today)}
            disabled={form.locked}
            onPress={() => setSheet('date')}
          />
          <NoteInput
            value={draft.note}
            onChangeText={(note) => change({ set: 'note', note })}
            onFocus={() => setNoteFocused(true)}
            onBlur={() => setNoteFocused(false)}
            disabled={form.locked}
          />
        </View>
      </View>
      <CategorySheet
        type={type}
        value={categoryId}
        onSelect={(id) => change({ set: 'category', type, id })}
        visible={sheet === 'category'}
        onClose={closeSheet}
      />
      <DateSheet
        value={date}
        today={today}
        onSelect={(next) => change({ set: 'date', date: next })}
        visible={sheet === 'date'}
        onClose={closeSheet}
      />
    </MoneyFormLayout>
  );
}

const styles = StyleSheet.create({
  top: {
    borderBottomLeftRadius: radius['r-sheet'],
    borderBottomRightRadius: radius['r-sheet'],
  },
  types: {
    alignItems: 'center',
  },
  amount: {
    paddingTop: 6,
    paddingBottom: spacing['space-8'],
    paddingHorizontal: spacing['space-20'],
  },
  content: {
    gap: GAP,
  },
  details: {
    flexDirection: 'row',
    gap: spacing['space-8'],
  },
});
