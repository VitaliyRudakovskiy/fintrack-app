import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { currentSession } from '@/api/currentSession';
import type { MoneyState } from '@/api/useMoneyMutation';
import { useMe } from '@/api/useMe';
import { useRetry } from '@/api/useRetry';
import { AmountText } from '@/components/ui/AmountText';
import { AppText } from '@/components/ui/AppText';
import { BalanceChange } from '@/components/ui/BalanceChange';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { LoadError } from '@/components/ui/LoadError';
import { NoteInput } from '@/components/ui/NoteInput';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { AFTER_CLOSE_MS, announce } from '@/lib/announce';
import { formatMoney, parseMoney, toAmountText } from '@/lib/money';
import type { MoneyInput } from '@/lib/pendingOperation';
import { radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { MoneyFormLayout } from './MoneyFormLayout';
import { OPENING_NO_RESPONSE } from './moneyFormState';
import { useBlurOnKeyboardHide } from './useBlurOnKeyboardHide';
import { useEntryLayout } from './useEntryLayout';
import { useMoneyForm } from './useMoneyForm';

const NBSP = '\u00A0';

/** Деньги, которые уже есть. Отменить запись нельзя, поэтому перед отправкой форма спрашивает. */
export function OpeningBalanceForm() {
  const { colors } = useTheme();
  const { data: me, isError, refetch } = useMe();
  const form = useMoneyForm('openingBalance', me?.id ?? null);
  const { retrying, retry } = useRetry(refetch);
  const layout = useEntryLayout();
  const compact = layout.variant !== 'regular';

  const [amountText, setAmountText] = useState('');
  const [note, setNote] = useState('');
  const [noteFocused, setNoteFocused] = useState(false);
  useBlurOnKeyboardHide(noteFocused);
  /** Что показано в окне: отправится именно это. */
  const [asked, setAsked] = useState<MoneyInput<'openingBalance'>['body'] | null>(null);
  const [shownKey, setShownKey] = useState<string>();

  const cents = parseMoney(amountText) ?? 0;

  const { operation } = form;
  if (operation && operation.key !== shownKey) {
    setShownKey(operation.key);
    setAsked(null);
    const { body } = operation;
    if (body.amount_cents !== cents) setAmountText(toAmountText(body.amount_cents));
    setNote(body.note ?? '');
  }

  const ask = () => {
    const text = note.trim();
    setAsked({ amount_cents: cents, ...(text ? { note: text } : null) });
  };

  // Форма после записи просто закрывается, поэтому об успехе только говорим.
  const settle = async (attempt: Promise<MoneyState | null>) => {
    const session = currentSession();
    const result = await attempt;
    if (result?.status === 'done' && currentSession() === session) {
      announce('Остаток внесён', AFTER_CLOSE_MS);
    }
  };

  const confirm = () => {
    if (!asked) return;
    setAsked(null);
    void settle(form.send({ body: asked }));
  };

  return (
    <MoneyFormLayout
      layout={layout}
      topColor="personal"
      top={
        <View style={[styles.top, { backgroundColor: colors.personal }]}>
          <ScreenHeader
            left="close"
            title="Начальный остаток"
            color="on-personal"
            leftDisabled={form.closeBlocked}
          />
          <View style={styles.amount}>
            <AmountText
              variant={compact ? 'amountHero' : 'amountInput'}
              color="on-personal"
              align="center"
              text={amountText}
            />
            <BalanceChange
              variant="inline"
              tone="personal"
              label="Мой баланс"
              fromCents={me?.balance_cents}
              toCents={me && form.showsNext ? me.balance_cents + cents : undefined}
            />
          </View>
        </View>
      }
      error={
        retrying || (isError && !me) ? (
          <LoadError variant="inline" retrying={retrying} onRetry={retry} />
        ) : undefined
      }
      banner={form.canRepeat ? { icon: 'wifi-slash', message: OPENING_NO_RESPONSE } : form.banner}
      keypad={
        noteFocused
          ? undefined
          : {
              value: amountText,
              onChange: (text) => {
                setAmountText(text);
                form.clearRefusal();
              },
              disabled: form.locked || asked !== null,
            }
      }
      button={
        form.canRepeat
          ? {
              title: 'Повторить',
              onPress: () => void settle(form.repeat()),
              loading: form.repeating,
            }
          : {
              title: cents === 0 ? 'Введите сумму' : 'Внести остаток',
              onPress: ask,
              loading: form.sending,
              disabled: !form.sending && (form.locked || cents === 0 || !me),
            }
      }
    >
      <View style={styles.text}>
        <AppText variant="amountSmall" accessibilityRole="header">
          Сколько у вас уже есть
        </AppText>
        <AppText variant="bodyText" color="ink-2">
          Внесите всё сразу или по частям: карту, потом наличные. В доходы эти деньги не попадут.
        </AppText>
      </View>
      <View style={styles.note}>
        <NoteInput
          value={note}
          onChangeText={(text) => {
            setNote(text);
            form.clearRefusal();
          }}
          onFocus={() => setNoteFocused(true)}
          onBlur={() => setNoteFocused(false)}
          disabled={form.locked}
        />
      </View>
      <ConfirmDialog
        visible={asked !== null}
        title={`Внести ${formatMoney(asked?.amount_cents ?? 0)}${NBSP}BYN?`}
        message="Проверьте сумму. Отменить или исправить остаток потом нельзя."
        confirmLabel={`Внести ${formatMoney(asked?.amount_cents ?? 0)}`}
        confirmVariant="primary"
        cancelLabel="Изменить сумму"
        onConfirm={confirm}
        onCancel={() => setAsked(null)}
      />
    </MoneyFormLayout>
  );
}

const styles = StyleSheet.create({
  top: {
    borderBottomLeftRadius: radius['r-sheet'],
    borderBottomRightRadius: radius['r-sheet'],
  },
  amount: {
    paddingTop: 6,
    paddingBottom: spacing['space-8'],
    paddingHorizontal: spacing['space-20'],
  },
  text: {
    gap: spacing['space-4'],
  },
  note: {
    flexDirection: 'row',
    marginTop: 14,
  },
});
