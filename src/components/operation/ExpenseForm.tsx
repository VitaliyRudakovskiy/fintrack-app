import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { queryKeys } from '@/api/keys';
import { useMe } from '@/api/useMe';
import { useOrderedCategories } from '@/api/useOrderedCategories';
import { useRetry } from '@/api/useRetry';
import { AmountText } from '@/components/ui/AmountText';
import { BalanceChange } from '@/components/ui/BalanceChange';
import { CategoryTile, TileGrid } from '@/components/ui/CategoryTile';
import { LoadError } from '@/components/ui/LoadError';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Skeleton } from '@/components/ui/Skeleton';
import { visibleTiles } from '@/lib/categoryOrder';
import { today } from '@/lib/dates';
import { parseMoney, toAmountText } from '@/lib/money';
import { radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { MoneyFormLayout } from './MoneyFormLayout';
import { useMoneyForm } from './useMoneyForm';

const TILES = 7;
const TILE_HEIGHT = 70;
const TYPES = [
  { value: 'expense', label: 'Расход' },
  { value: 'income', label: 'Доход' },
] as const;

const soon = () => {};

export function ExpenseForm() {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const { data: me, isError: meFailed, refetch: refetchMe } = useMe();
  const { categories, isPending, isError: categoriesFailed } = useOrderedCategories('expense');
  const form = useMoneyForm('transaction', me?.id ?? null);
  const reloadCategories = () => queryClient.refetchQueries({ queryKey: queryKeys.categories });
  const { retrying, retry } = useRetry(() =>
    Promise.all([me ? null : refetchMe(), categories ? null : reloadCategories()]),
  );

  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [restoredKey, setRestoredKey] = useState<string>();

  const { restored } = form;
  if (restored?.kind === 'transaction' && restored.key !== restoredKey) {
    setRestoredKey(restored.key);
    setAmount(toAmountText(restored.body.amount_cents));
    setCategoryId(restored.body.category_id);
  }

  const cents = parseMoney(amount) ?? 0;
  // Категорию могли удалить, пока форма открыта.
  const category = categories?.find(({ id }) => id === categoryId);
  const failed = retrying || (meFailed && !me) || (categoriesFailed && !categories);

  const record = async () => {
    if (!category) return;
    const { status } = await form.send({
      body: {
        amount_cents: cents,
        type: 'expense',
        category_id: category.id,
        date: today(new Date()),
      },
    });
    if (status === 'failed') void reloadCategories();
  };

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
                value="expense"
                onChange={soon}
                disabled={form.locked}
              />
            </View>
          </ScreenHeader>
          <View style={styles.amount}>
            <AmountText variant="amountInput" color="on-personal" align="center" text={amount} />
            <BalanceChange
              variant="inline"
              tone="personal"
              label="Мой баланс"
              fromCents={me?.balance_cents}
              toCents={me && form.showsNext ? me.balance_cents - cents : undefined}
            />
          </View>
        </View>
      }
      error={
        failed ? <LoadError variant="inline" retrying={retrying} onRetry={retry} /> : undefined
      }
      banner={form.banner}
      keypad={{
        value: amount,
        onChange: (next) => {
          setAmount(next);
          form.clearRefusal();
        },
        disabled: form.locked,
      }}
      button={{
        title:
          cents === 0
            ? 'Введите сумму'
            : category || form.locked
              ? 'Записать расход'
              : 'Выберите категорию',
        onPress: () => void record(),
        loading: form.sending,
        disabled: !form.sending && (form.locked || cents === 0 || !category || !me),
      }}
    >
      {isPending ? (
        <TileGrid>
          {Array.from({ length: TILES + 1 }, (_, index) => (
            <Skeleton key={index} height={TILE_HEIGHT} radius={radius['r-button']} />
          ))}
        </TileGrid>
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
              onPress={() => {
                setCategoryId(id);
                form.clearRefusal();
              }}
            />
          ))}
          <CategoryTile
            name="Все"
            icon="squares-four"
            color={colors.ink}
            disabled={form.locked}
            onPress={soon}
          />
        </TileGrid>
      ) : null}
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
});
