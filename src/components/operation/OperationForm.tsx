import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useReducer, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { queryKeys } from '@/api/keys';
import { getSavings } from '@/api/savings';
import { useMe } from '@/api/useMe';
import { useOrderedCategories } from '@/api/useOrderedCategories';
import type { MoneyState } from '@/api/useMoneyMutation';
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
import { NO_RESPONSE } from './moneyFormState';
import { NoCategories } from './NoCategories';
import {
  draftReducer,
  initialDraft,
  isSameInput,
  type DraftAction,
  type FormInput,
} from './operationDraft';
import { useBlurOnKeyboardHide } from './useBlurOnKeyboardHide';
import { useOperationMoney } from './useOperationMoney';

const TILES = 7;
const TILE_HEIGHT = 70;
const GAP = 10;
const TYPES = [
  { value: 'expense', label: 'Расход' },
  { value: 'income', label: 'Доход' },
] as const;
const RECORD = { expense: 'Записать расход', income: 'Записать доход' } as const;

/** Из адреса; действуют только при открытии. */
type OperationFormProps = {
  source?: string;
  type?: string;
};

/** Запись расхода, дохода или траты из копилки. */
export function OperationForm(params: OperationFormProps) {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const [draft, dispatch] = useReducer(draftReducer, params, initialDraft);
  const { source, type, amountText } = draft;
  const fromSavings = source === 'savings';
  const { data: me, isError: meFailed, refetch: refetchMe } = useMe();
  const { categories, isPending, isError: categoriesFailed } = useOrderedCategories(type);
  const {
    data: savings,
    isError: savingsFailed,
    refetch: refetchSavings,
  } = useQuery({
    queryKey: queryKeys.savings,
    queryFn: ({ signal }) => getSavings(signal),
    enabled: fromSavings,
  });
  const form = useOperationMoney(source, me?.id ?? null);
  const reloadCategories = () => queryClient.refetchQueries({ queryKey: queryKeys.categories });
  const { retrying, retry } = useRetry(() =>
    Promise.all([
      me ? null : refetchMe(),
      categories ? null : reloadCategories(),
      savings || !fromSavings ? null : refetchSavings(),
    ]),
  );

  const today = useToday();
  const [sheet, setSheet] = useState<'date' | 'category' | null>(null);
  const closeSheet = () => setSheet(null);
  const [noteFocused, setNoteFocused] = useState(false);
  useBlurOnKeyboardHide(noteFocused);
  const [sent, setSent] = useState<FormInput | null>(null);
  const [shownKey, setShownKey] = useState<string>();

  const { operation } = form;
  if (operation && operation.key !== shownKey) {
    setShownKey(operation.key);
    // Свой ввод не трогать: «сегодня» в нём должно остаться сегодняшним днём.
    if (!isSameInput(sent, operation)) {
      dispatch({ set: 'operation', operation });
      setSheet(null);
    }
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
  const balance = fromSavings ? savings?.balance_cents : me?.balance_cents;
  const failed =
    retrying ||
    (meFailed && !me) ||
    (categoriesFailed && !categories) ||
    // Без суммы копилки записать можно, поэтому полоса самой операции важнее.
    (fromSavings && savingsFailed && !savings && !form.banner);

  const settle = (result: MoneyState | null) => {
    if (result?.status === 'failed') void reloadCategories();
  };

  const record = async () => {
    if (!category) return;
    const note = draft.note.trim();
    const body = {
      amount_cents: cents,
      category_id: category.id,
      // Не today: экран мог ещё не заметить полночь.
      date: draft.pickedDate ?? minskToday(new Date()),
      ...(note ? { note } : null),
    };
    const input: FormInput = fromSavings
      ? { kind: 'savingsSpend', body }
      : { kind: 'transaction', body: { ...body, type } };
    setSent(input);
    settle(await form.send(input));
  };

  const date = operation?.body.date ?? draft.pickedDate ?? today;

  return (
    <MoneyFormLayout
      topColor={source}
      top={
        <View style={[styles.top, { backgroundColor: colors[source] }]}>
          {fromSavings ? (
            <ScreenHeader
              left="close"
              title="Из копилки"
              color="on-savings"
              leftDisabled={form.closeBlocked}
            />
          ) : (
            <ScreenHeader left="close" color="on-personal" leftDisabled={form.closeBlocked}>
              <View style={styles.types}>
                <SegmentedControl
                  variant="personal"
                  options={TYPES}
                  value={type}
                  // Без disabled: он побледнел бы, а нажатия запертая форма и так пропускает.
                  onChange={(next) => change({ set: 'type', type: next })}
                />
              </View>
            </ScreenHeader>
          )}
          <View style={styles.amount}>
            <AmountText
              variant="amountInput"
              color={`on-${source}`}
              align="center"
              text={amountText}
            />
            <BalanceChange
              variant="inline"
              tone={source}
              label={fromSavings ? 'Общая копилка' : 'Мой баланс'}
              fromCents={balance}
              toCents={
                balance !== undefined && form.showsNext
                  ? balance + (type === 'income' ? cents : -cents)
                  : undefined
              }
            />
          </View>
        </View>
      }
      error={
        failed ? <LoadError variant="inline" retrying={retrying} onRetry={retry} /> : undefined
      }
      banner={form.canRepeat ? { icon: 'wifi-slash', message: NO_RESPONSE } : form.banner}
      keypad={
        noteFocused
          ? undefined
          : {
              value: amountText,
              onChange: (text) => change({ set: 'amount', text }),
              disabled: form.locked || sheet !== null,
            }
      }
      button={
        form.canRepeat
          ? {
              title: 'Повторить',
              onPress: () => void form.repeat().then(settle),
              loading: form.repeating,
            }
          : {
              title:
                categories?.length === 0 || (cents > 0 && (category || form.locked))
                  ? RECORD[type]
                  : cents === 0
                    ? 'Введите сумму'
                    : 'Выберите категорию',
              onPress: () => void record(),
              loading: form.sending,
              disabled: !form.sending && (form.locked || cents === 0 || !category || !me),
            }
      }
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
