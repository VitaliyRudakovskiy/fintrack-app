import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import type { Goal, GoalInput } from '@/api/goals';
import { invalidateAfter } from '@/api/invalidate';
import { FormScreen } from '@/components/form/FormScreen';
import { useFormSubmit } from '@/components/form/useFormSubmit';
import { useRestoreFocus } from '@/components/form/useRestoreFocus';
import { TextField } from '@/components/ui/TextField';
import { toAmountText } from '@/lib/money';
import { spacing } from '@/theme/layout';

import { goalInput, isWrongAmount } from './goalFormInput';

/** Предела в API нет: длиннее название не помещается в строки списков. */
const NAME_MAX = 60;

type GoalFormProps = {
  title: string;
  submitLabel: string;
  initial?: GoalInput;
  failedText: string;
  unknownText: string;
  onSubmit: (input: GoalInput) => Promise<Goal>;
  /** Экран уже можно закрыть. */
  onSaved: (goal: Goal) => void;
};

/** Название и необязательная сумма цели. */
export function GoalForm({
  title,
  submitLabel,
  initial,
  failedText,
  unknownText,
  onSubmit,
  onSaved,
}: GoalFormProps) {
  const queryClient = useQueryClient();
  const { submit, busy, failure, clearFailure } = useFormSubmit(onSubmit, onSaved);
  const [name, setName] = useState(initial?.name ?? '');
  const [amount, setAmount] = useState(() =>
    initial?.target_cents ? toAmountText(initial.target_cents) : '',
  );
  const [amountFinished, setAmountFinished] = useState(false);
  const nameField = useRef<ComponentRef<typeof TextInput>>(null);
  const amountField = useRef<ComponentRef<typeof TextInput>>(null);
  const { remember } = useRestoreFocus(busy);

  useEffect(() => {
    nameField.current?.focus();
  }, []);

  const input = goalInput(name, amount);
  const unknown = failure?.kind === 'unknown';

  const save = async () => {
    // Повтор без правки мог бы создать вторую такую же цель.
    if (!input || unknown) return;
    remember([nameField, amountField]);
    const result = await submit(input);
    if (result?.kind === 'unknown') void invalidateAfter('goal', queryClient);
  };

  return (
    <FormScreen
      title={title}
      busy={busy}
      error={
        failure && {
          message: unknown ? unknownText : failedText,
          icon: unknown ? 'wifi-slash' : 'warning-circle',
        }
      }
      submitLabel={submitLabel}
      submitDisabled={input === null}
      submitBlocked={unknown}
      onSubmit={() => void save()}
    >
      <View style={styles.fields}>
        <TextField
          ref={nameField}
          label="Название"
          value={name}
          onChangeText={(text) => {
            setName(text);
            clearFailure();
          }}
          maxLength={NAME_MAX}
          returnKeyType="next"
          onSubmitEditing={() => amountField.current?.focus()}
          disabled={busy}
        />
        <TextField
          ref={amountField}
          label="Сколько накопить, BYN"
          hint="Сумму можно не указывать. Накопить больше тоже можно."
          error={isWrongAmount(amount, amountFinished) ? 'Неверная сумма' : undefined}
          value={amount}
          onChangeText={(text) => {
            setAmount(text);
            setAmountFinished(false);
            clearFailure();
          }}
          onBlur={() => setAmountFinished(true)}
          keyboardType="decimal-pad"
          returnKeyType="done"
          onSubmitEditing={() => void save()}
          disabled={busy}
        />
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  fields: {
    gap: spacing['space-16'],
    paddingTop: spacing['space-12'],
  },
});
