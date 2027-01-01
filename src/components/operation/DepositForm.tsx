import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useReducer, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { currentSession } from '@/api/currentSession';
import type { DepositReceipt } from '@/api/deposits';
import { getGoals, type Goal } from '@/api/goals';
import { queryKeys } from '@/api/keys';
import { getSavings } from '@/api/savings';
import { useMe } from '@/api/useMe';
import type { MoneyState } from '@/api/useMoneyMutation';
import { useRetry } from '@/api/useRetry';
import {
  depositInput,
  depositReducer,
  initialDeposit,
  isShown,
  lostGoal,
  type DepositAction,
  type DepositParams,
} from '@/components/deposit/depositDraft';
import { showDeposited } from '@/components/deposit/showDeposited';
import { AmountText } from '@/components/ui/AmountText';
import { AppText } from '@/components/ui/AppText';
import { BalanceChange } from '@/components/ui/BalanceChange';
import { Chip, ChipRow } from '@/components/ui/Chip';
import { LoadError } from '@/components/ui/LoadError';
import { LayerStack, MoneyLayer } from '@/components/ui/MoneyLayer';
import { NoteInput } from '@/components/ui/NoteInput';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { useSnackbar } from '@/components/ui/Snackbar';
import { activeGoals } from '@/lib/goals';
import { parseMoney } from '@/lib/money';
import { spacing } from '@/theme/layout';

import { MoneyFormLayout } from './MoneyFormLayout';
import { LOST_GOAL, NO_RESPONSE, refusedGoal } from './moneyFormState';
import { UnknownResultDialog } from './UnknownResultDialog';
import { useDepositMoney } from './useDepositMoney';
import { useEntryLayout } from './useEntryLayout';
import { useUnsureClose } from './useUnsureClose';

const LAYER_HEIGHT = 60;
const LAYER_SIDES = 18;
const GAP = 14;
const COMPACT_GAP = 10;
/** Поля ряда чипов под обводку фокуса. */
const CHIPS_OUTSET = -spacing['space-4'];

/** Пополнение копилки или цели с личного баланса. Параметры из адреса действуют при открытии. */
export function DepositForm(params: DepositParams) {
  const [draft, dispatch] = useReducer(depositReducer, params, initialDeposit);
  const { recipient, lost } = draft;
  const toSavings = recipient === 'savings';
  const queryClient = useQueryClient();
  const snackbar = useSnackbar();

  const me = useMe();
  const savings = useQuery({
    queryKey: queryKeys.savings,
    queryFn: ({ signal }) => getSavings(signal),
  });
  const goals = useQuery({
    queryKey: queryKeys.goals.list,
    queryFn: ({ signal }) => getGoals(signal),
  });
  const closing = useUnsureClose();
  const form = useDepositMoney(recipient, me.data?.id ?? null, closing.onUnsureClose);
  // Исход стал известен, пока окно открыто: спрашивать больше не о чем.
  if (closing.asking && !form.unsure) closing.dismiss();
  const { retrying, retry } = useRetry(() =>
    Promise.all(
      [me, savings, goals].map(({ data, isError, refetch }) =>
        data && !isError ? null : refetch(),
      ),
    ),
  );

  const layout = useEntryLayout();
  const compact = layout.variant !== 'regular';
  const [noteFocused, setNoteFocused] = useState(false);
  const [shownKey, setShownKey] = useState<string>();

  const { operation } = form;
  if (operation && operation.key !== shownKey) {
    setShownKey(operation.key);
    if (!isShown(draft, operation)) dispatch({ set: 'operation', operation });
  }

  // У запертой формы цель прежняя, что бы с ней ни случилось: повтор уйдёт в неё же.
  const nowLost =
    form.locked || typeof recipient !== 'number'
      ? null
      : (refusedGoal(form.refusal) ??
        lostGoal(recipient, goals.data, !goals.isFetching && !goals.isError));
  if (nowLost) dispatch({ set: 'lost', lost: nowLost });

  const change = (action: DepositAction) => {
    if (form.locked) return;
    dispatch(action);
    form.clearRefusal();
  };

  // По ответу, а не по состоянию экрана: к этому времени его могли закрыть.
  const settle = async (attempt: Promise<MoneyState | null>) => {
    const session = currentSession();
    const result = await attempt;
    if (result?.status !== 'done' || !result.operation) return;
    const { id, amount_cents } = result.data as DepositReceipt;
    const sent = result.operation;
    if (sent.kind === 'savingsDeposit') {
      showDeposited(snackbar, { kind: sent.kind, id }, amount_cents, undefined, session);
    } else if (sent.kind === 'goalDeposit') {
      const { kind, goalId } = sent;
      const all = queryClient.getQueryData<Goal[]>(queryKeys.goals.list);
      const name = all?.find((item) => item.id === goalId)?.name;
      showDeposited(snackbar, { kind, id, goalId }, amount_cents, name, session);
    }
  };

  const repeat = () => void settle(form.repeat());

  const cents = parseMoney(draft.amountText) ?? 0;
  const input = depositInput(draft);
  const goal = goals.data?.find(({ id }) => id === recipient);
  // Прежний список о выбранной цели может ещё не знать.
  const goalsFailed = goals.isError && (!goals.data || (typeof recipient === 'number' && !goal));
  const meFailed = me.isError && !me.data;
  const savingsFailed = savings.isError && !savings.data;
  const failed =
    retrying ||
    meFailed ||
    // Для повтора эти данные не нужны, а вторая «Повторить» только запутала бы.
    (!form.canRepeat && (goalsFailed || (toSavings && savingsFailed)));

  return (
    <MoneyFormLayout
      layout={layout}
      top={
        <View>
          <ScreenHeader
            left="close"
            title="Пополнить"
            leftDisabled={form.closeBlocked}
            onLeftPress={form.unsure ? closing.ask : undefined}
          />
          <View style={styles.amount}>
            <AmountText
              variant={compact ? 'amountHero' : 'amountInput'}
              align="center"
              text={draft.amountText}
            />
          </View>
        </View>
      }
      banner={
        form.canRepeat
          ? { icon: 'wifi-slash', message: NO_RESPONSE }
          : lost
            ? { message: LOST_GOAL[lost] }
            : form.banner
      }
      keypad={
        noteFocused
          ? undefined
          : {
              value: draft.amountText,
              onChange: (text) => change({ set: 'amount', text }),
              disabled: form.locked,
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
                cents === 0 ? 'Введите сумму' : toSavings ? 'Пополнить копилку' : 'Пополнить цель',
              onPress: () => {
                if (input) void settle(form.send(input));
              },
              loading: form.sending,
              disabled:
                !form.sending && (form.locked || !input || !me.data || (!toSavings && !goal)),
            }
      }
    >
      <View style={[styles.content, compact && styles.compact]}>
        <View role="group" aria-label="Куда" style={styles.chips}>
          <ChipRow>
            <Chip
              key="savings"
              label="Копилка"
              tone="savings"
              selected={toSavings}
              disabled={form.locked}
              onPress={() => change({ set: 'recipient', recipient: 'savings' })}
            />
            {activeGoals(goals.data ?? []).map(({ id, name }) => (
              <Chip
                key={id}
                label={name}
                tone="goal"
                selected={id === recipient}
                disabled={form.locked}
                onPress={() => change({ set: 'recipient', recipient: id })}
              />
            ))}
          </ChipRow>
        </View>
        <LayerStack roundedTop roundedBottom>
          <Balance
            tone="personal"
            label="Мой баланс"
            cents={me.data?.balance_cents}
            change={form.showsNext ? -cents : undefined}
            failed={meFailed}
          />
          {recipient === null ? null : toSavings ? (
            <Balance
              tone="savings"
              label="Копилка"
              cents={savings.data?.balance_cents}
              change={form.showsNext ? cents : undefined}
              failed={savingsFailed}
            />
          ) : (
            <Balance
              tone="goal"
              label={goal?.name ?? 'Цель'}
              cents={goal?.current_cents}
              change={form.showsNext ? cents : undefined}
              // Закрытой или удалённой эта цель бывает только у запертой формы.
              failed={goal ? goal.status === 'archived' : goalsFailed || !goals.isFetching}
            />
          )}
        </LayerStack>
        {failed ? <LoadError variant="inline" retrying={retrying} onRetry={retry} /> : null}
        <View style={styles.note}>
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
        visible={closing.asking}
        type="deposit"
        onRepeat={() => {
          closing.dismiss();
          repeat();
        }}
        onOpenList={() => void closing.openList(() => form.leave(true))}
        onDismiss={closing.dismiss}
        failed={closing.failed}
      />
    </MoneyFormLayout>
  );
}

const ON_TONE = { personal: 'on-personal', savings: 'on-savings', goal: 'on-goal' } as const;

type BalanceProps = {
  tone: keyof typeof ON_TONE;
  label: string;
  cents?: number;
  /** undefined: «станет» не показывать. */
  change?: number;
  /** Сумма неизвестна, и ждать её нечего. */
  failed: boolean;
};

function Balance({ tone, label, cents, change, failed }: BalanceProps) {
  if (failed) {
    return (
      <MoneyLayer tone={tone}>
        <View style={styles.failed}>
          <AppText variant="labelStrong" color={ON_TONE[tone]} numberOfLines={1}>
            {label}
          </AppText>
        </View>
      </MoneyLayer>
    );
  }
  return (
    <BalanceChange
      variant="layer"
      tone={tone}
      label={label}
      fromCents={cents}
      toCents={cents === undefined || change === undefined ? undefined : cents + change}
    />
  );
}

const styles = StyleSheet.create({
  amount: {
    paddingTop: 6,
    paddingHorizontal: spacing['space-20'],
  },
  content: {
    gap: GAP,
  },
  compact: {
    gap: COMPACT_GAP,
  },
  // Ряд прокручивается от края до края экрана, поля у него свои.
  chips: {
    marginVertical: CHIPS_OUTSET,
    marginHorizontal: -spacing['space-20'],
  },
  note: {
    flexDirection: 'row',
  },
  failed: {
    justifyContent: 'center',
    minHeight: LAYER_HEIGHT,
    paddingHorizontal: LAYER_SIDES,
  },
});
