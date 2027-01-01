import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { queryKeys } from '@/api/keys';
import { getSavings } from '@/api/savings';
import { useMe } from '@/api/useMe';
import { useRetry } from '@/api/useRetry';
import { AmountText } from '@/components/ui/AmountText';
import { AppText } from '@/components/ui/AppText';
import { BalanceChange } from '@/components/ui/BalanceChange';
import { LoadError } from '@/components/ui/LoadError';
import { LayerStack, MoneyLayer } from '@/components/ui/MoneyLayer';
import { NoteInput } from '@/components/ui/NoteInput';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { parseMoney, toAmountText } from '@/lib/money';
import { spacing } from '@/theme/layout';

import { MoneyFormLayout } from './MoneyFormLayout';
import { useMoneyForm } from './useMoneyForm';

const LAYER_HEIGHT = 60;
const LAYER_SIDES = 18;
const GAP = 14;

export function DepositForm() {
  const me = useMe();
  const savings = useQuery({
    queryKey: queryKeys.savings,
    queryFn: ({ signal }) => getSavings(signal),
  });
  const form = useMoneyForm('savingsDeposit', me.data?.id ?? null);
  const { retrying, retry } = useRetry(() =>
    Promise.all([me, savings].map(({ data, refetch }) => (data ? null : refetch()))),
  );

  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [noteFocused, setNoteFocused] = useState(false);
  const [restoredKey, setRestoredKey] = useState<string>();

  const { restored } = form;
  if (restored?.kind === 'savingsDeposit' && restored.key !== restoredKey) {
    setRestoredKey(restored.key);
    setAmount(toAmountText(restored.body.amount_cents));
    setNote(restored.body.note ?? '');
  }

  const cents = parseMoney(amount) ?? 0;
  const meFailed = me.isError && !me.data;
  const savingsFailed = savings.isError && !savings.data;

  const deposit = () => {
    const text = note.trim();
    void form.send({ body: { amount_cents: cents, ...(text ? { note: text } : null) } });
  };

  return (
    <MoneyFormLayout
      top={
        <View>
          <ScreenHeader left="close" title="Пополнить" leftDisabled={form.closeBlocked} />
          <View style={styles.amount}>
            <AmountText variant="amountInput" align="center" text={amount} />
          </View>
        </View>
      }
      banner={form.banner}
      keypad={
        noteFocused
          ? undefined
          : {
              value: amount,
              onChange: (next) => {
                setAmount(next);
                form.clearRefusal();
              },
              disabled: form.locked,
            }
      }
      button={{
        title: cents === 0 ? 'Введите сумму' : 'Пополнить копилку',
        onPress: deposit,
        loading: form.sending,
        disabled: !form.sending && (form.locked || cents === 0 || !me.data),
      }}
    >
      <View style={styles.content}>
        <LayerStack roundedTop roundedBottom>
          <Balance
            tone="personal"
            label="Мой баланс"
            cents={me.data?.balance_cents}
            change={form.showsNext ? -cents : undefined}
            failed={meFailed}
          />
          <Balance
            tone="savings"
            label="Копилка"
            cents={savings.data?.balance_cents}
            change={form.showsNext ? cents : undefined}
            failed={savingsFailed}
          />
        </LayerStack>
        {retrying || meFailed || savingsFailed ? (
          <LoadError variant="inline" retrying={retrying} onRetry={retry} />
        ) : null}
        <View style={styles.note}>
          <NoteInput
            value={note}
            onChangeText={(next) => {
              setNote(next);
              form.clearRefusal();
            }}
            onFocus={() => setNoteFocused(true)}
            onBlur={() => setNoteFocused(false)}
            disabled={form.locked}
          />
        </View>
      </View>
    </MoneyFormLayout>
  );
}

type BalanceProps = {
  tone: 'personal' | 'savings';
  label: string;
  cents?: number;
  /** undefined: «станет» не показывать. */
  change?: number;
  failed: boolean;
};

function Balance({ tone, label, cents, change, failed }: BalanceProps) {
  if (failed) {
    return (
      <MoneyLayer tone={tone}>
        <View style={styles.failed}>
          <AppText variant="labelStrong" color={tone === 'personal' ? 'on-personal' : 'on-savings'}>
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
  note: {
    flexDirection: 'row',
  },
  failed: {
    justifyContent: 'center',
    minHeight: LAYER_HEIGHT,
    paddingHorizontal: LAYER_SIDES,
  },
});
