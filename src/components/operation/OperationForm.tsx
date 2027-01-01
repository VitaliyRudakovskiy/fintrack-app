import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useReducer, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Category } from '@/api/categories';
import { ApiError } from '@/api/client';
import { currentSession } from '@/api/currentSession';
import { queryKeys } from '@/api/keys';
import { getSavings } from '@/api/savings';
import { useSession } from '@/api/session';
import type { Transaction } from '@/api/transactions';
import { useMe } from '@/api/useMe';
import { useOrderedCategories } from '@/api/useOrderedCategories';
import type { MoneyState } from '@/api/useMoneyMutation';
import { useRetry } from '@/api/useRetry';
import { CategorySheet } from '@/components/category/CategorySheet';
import { AmountText } from '@/components/ui/AmountText';
import { BalanceChange } from '@/components/ui/BalanceChange';
import { Button } from '@/components/ui/Button';
import { CategoryTile, TileGrid } from '@/components/ui/CategoryTile';
import { Chip } from '@/components/ui/Chip';
import { LoadError } from '@/components/ui/LoadError';
import { NoteInput } from '@/components/ui/NoteInput';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Skeleton } from '@/components/ui/Skeleton';
import { useSnackbar } from '@/components/ui/Snackbar';
import { visibleTiles } from '@/lib/categoryOrder';
import { useCreatedCategory } from '@/lib/createdCategory';
import { formatDayShort, today as minskToday } from '@/lib/dates';
import { formatMoney, parseMoney, toAmountText } from '@/lib/money';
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
import { shortageCents } from './shortage';
import { showRecorded } from './showRecorded';
import { SourceSheet } from './SourceSheet';
import { UnknownResultDialog } from './UnknownResultDialog';
import { useBlurOnKeyboardHide } from './useBlurOnKeyboardHide';
import { useEntryLayout } from './useEntryLayout';
import { useOperationMoney } from './useOperationMoney';

const TILES = { regular: 7, compact: 3, scroll: 3 } as const;
const TILE_HEIGHT = 70;
const GAP = 10;
const COMPACT_GAP = 8;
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
  const snackbar = useSnackbar();
  const [draft, dispatch] = useReducer(draftReducer, params, initialDraft);
  const { source, type, amountText } = draft;
  const fromSavings = source === 'savings';
  const { data: me, isError: meFailed, refetch: refetchMe } = useMe();
  const { categories, isPending, isError: categoriesFailed } = useOrderedCategories(type);
  const {
    data: savings,
    dataUpdatedAt: savingsUpdatedAt,
    isError: savingsFailed,
    isFetching: savingsFetching,
    refetch: refetchSavings,
  } = useQuery({
    queryKey: queryKeys.savings,
    queryFn: ({ signal }) => getSavings(signal),
    enabled: fromSavings,
  });
  const [closing, setClosing] = useState(false);
  const [openFailed, setOpenFailed] = useState(false);
  const askClose = () => {
    setOpenFailed(false);
    // «Назад» браузера доходит и сюда, поверх открытого окна: тогда оно закрывается.
    setClosing(!closing);
  };
  const { status: sessionStatus } = useSession();
  const form = useOperationMoney(
    source,
    me?.id ?? null,
    // Сеанс закончился: вместо формы будет вход.
    sessionStatus === 'signedIn' ? askClose : undefined,
  );
  // Исход стал известен, пока окно открыто: спрашивать больше не о чем.
  if (closing && !form.unsure) setClosing(false);
  const reloadCategories = () => queryClient.refetchQueries({ queryKey: queryKeys.categories });
  const { retrying, retry } = useRetry(() =>
    Promise.all([
      me ? null : refetchMe(),
      categories ? null : reloadCategories(),
      (savings && !savingsFailed) || !fromSavings ? null : refetchSavings(),
    ]),
  );

  const layout = useEntryLayout();
  const compact = layout.variant !== 'regular';
  const rows = compact ? 1 : 2;
  const tiles = TILES[layout.variant];

  const today = useToday();
  const [sheet, setSheet] = useState<'date' | 'category' | 'source' | null>(null);
  const closeSheet = () => setSheet(null);
  const [noteFocused, setNoteFocused] = useState(false);
  useBlurOnKeyboardHide(noteFocused);
  const [sent, setSent] = useState<FormInput | null>(null);
  const [shownKey, setShownKey] = useState<string>();

  /** Возраст остатка, при котором сервер ответил, что денег в копилке не хватает. */
  const [refusedAt, setRefusedAt] = useState<number | null>(null);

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
  // Пока операция не завершена, остаток уже может её включать.
  const shortage = form.locked ? null : shortageCents(source, cents, savings?.balance_cents);
  const outdated = fromSavings && refusedAt !== null && savingsUpdatedAt <= refusedAt;
  const failed =
    retrying ||
    (meFailed && !me) ||
    (categoriesFailed && !categories) ||
    // Без суммы копилки записать можно, поэтому полоса самой операции важнее.
    (fromSavings &&
      savingsFailed &&
      shortage === null &&
      !form.canRepeat &&
      (outdated || (!savings && !form.banner)));

  // По ответу, а не по состоянию экрана: к этому времени его могли закрыть.
  const settle = async (attempt: Promise<MoneyState | null>) => {
    const session = currentSession();
    const result = await attempt;
    if (result?.status === 'failed') {
      void reloadCategories();
      const { error } = result;
      const empty = error instanceof ApiError && error.code === 'insufficient_funds';
      setRefusedAt(empty ? savingsUpdatedAt : null);
    }
    if (result?.status !== 'done') return;
    const transaction = result.data as Transaction;
    const all = queryClient.getQueryData<Category[]>(queryKeys.categories);
    const name = all?.find(({ id }) => id === transaction.category_id)?.name;
    showRecorded(snackbar, transaction, name, session);
  };

  const record = () => {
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
    void settle(form.send(input));
  };

  const repeat = () => void settle(form.repeat());
  const openList = async () => {
    setOpenFailed(false);
    if ((await form.leave()) === false) setOpenFailed(true);
  };

  // Ждём остаток, которого не хватило: по прежнему сервер отказал бы снова.
  const reloading = outdated && (savingsFetching || !savingsFailed);
  const shortageBanner = (missing: number) => {
    const rest = cents - missing;
    return {
      message: `Не хватает ${formatMoney(missing)}`,
      ...(rest > 0 && {
        actionLabel: `Взять ${formatMoney(rest)}`,
        onAction: () => change({ set: 'amount', text: toAmountText(rest) }),
      }),
    };
  };

  // У дохода источник один.
  const canPickSource = type === 'expense' && !form.locked;
  const createCategory = () => {
    // Второе нажатие, пока панель уезжает.
    if (sheet !== 'category') return;
    closeSheet();
    router.push(`/categories/new?type=${type}`);
  };
  const date = operation?.body.date ?? draft.pickedDate ?? today;

  return (
    <MoneyFormLayout
      layout={layout}
      topColor={source}
      top={
        <View style={[styles.top, { backgroundColor: colors[source] }]}>
          {fromSavings ? (
            <ScreenHeader
              left="close"
              title="Из копилки"
              color="on-savings"
              leftDisabled={form.closeBlocked}
              onLeftPress={form.unsure ? askClose : undefined}
            />
          ) : (
            <ScreenHeader
              left="close"
              color="on-personal"
              leftDisabled={form.closeBlocked}
              onLeftPress={form.unsure ? askClose : undefined}
            >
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
              variant={compact ? 'amountHero' : 'amountInput'}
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
                balance !== undefined && form.showsNext && shortage === null
                  ? balance + (type === 'income' ? cents : -cents)
                  : undefined
              }
              onPress={canPickSource ? () => setSheet('source') : undefined}
              showCaret={canPickSource}
            />
          </View>
        </View>
      }
      error={
        failed ? <LoadError variant="inline" retrying={retrying} onRetry={retry} /> : undefined
      }
      banner={
        form.canRepeat
          ? { icon: 'wifi-slash', message: NO_RESPONSE }
          : // Отказ без действия: нехватка объясняет его точнее.
            shortage !== null && !form.banner?.onAction
            ? shortageBanner(shortage)
            : form.banner
      }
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
              onPress: repeat,
              loading: form.repeating,
            }
          : {
              title:
                categories?.length === 0 || (cents > 0 && (category || form.locked))
                  ? RECORD[type]
                  : cents === 0
                    ? 'Введите сумму'
                    : 'Выберите категорию',
              onPress: record,
              loading: form.sending,
              disabled:
                !form.sending &&
                (form.locked || cents === 0 || !category || !me || shortage !== null || reloading),
            }
      }
    >
      <View style={[styles.content, compact && styles.compact]}>
        {isPending ? (
          <TileGrid rows={rows}>
            {Array.from({ length: tiles + 1 }, (_, index) => (
              <Skeleton key={index} height={TILE_HEIGHT} radius={radius['r-button']} />
            ))}
          </TileGrid>
        ) : categories?.length === 0 && !form.locked ? (
          <NoCategories type={type} />
        ) : categories ? (
          <TileGrid rows={rows}>
            {visibleTiles(categories, categoryId, tiles).map(({ id, name, icon, color }) => (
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
      <UnknownResultDialog
        visible={closing}
        type={type}
        onRepeat={() => {
          setClosing(false);
          repeat();
        }}
        onOpenList={() => void openList()}
        onDismiss={() => setClosing(false)}
        failed={openFailed}
      />
      <SourceSheet
        value={source}
        amountCents={cents}
        onSelect={(next) => {
          if (next !== source) change({ set: 'source', source: next });
        }}
        visible={sheet === 'source'}
        onClose={closeSheet}
      />
      <CategorySheet
        type={type}
        value={categoryId}
        onSelect={(id) => change({ set: 'category', type, id })}
        visible={sheet === 'category'}
        onClose={closeSheet}
        footer={
          <Button title="Новая категория" variant="soft" fullWidth onPress={createCategory} />
        }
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
  compact: {
    gap: COMPACT_GAP,
  },
  details: {
    flexDirection: 'row',
    gap: spacing['space-8'],
  },
});
