import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import type { Goal, GoalInput } from '@/api/goals';
import { invalidateAfter } from '@/api/invalidate';
import { FormScreen } from '@/components/form/FormScreen';
import { UnsavedDialog } from '@/components/form/UnsavedDialog';
import { useFormSubmit } from '@/components/form/useFormSubmit';
import { useRestoreFocus } from '@/components/form/useRestoreFocus';
import { useUnsavedChanges } from '@/components/form/useUnsavedChanges';
import { TextField } from '@/components/ui/TextField';
import { formatMoney } from '@/lib/money';
import { spacing } from '@/theme/layout';

import { goalInput, isWrongAmount, parseTarget } from './goalFormInput';

/** Предела в API нет: длиннее название не помещается в строки списков. */
const NAME_MAX = 60;

type GoalFormProps = {
  title: string;
  submitLabel: string;
  /** Цель, которую меняют: без изменений отправлять нечего, зато повтор безопасен. */
  initial?: GoalInput;
  failedText: string;
  unknownText: string;
  /** Почему отправить уже нельзя. Ввод остаётся на экране. */
  locked?: string | null;
  onSubmit: (input: GoalInput) => Promise<Goal>;
  onRefused?: (error: unknown) => void;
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
  locked = null,
  onSubmit,
  onRefused,
  onSaved,
}: GoalFormProps) {
  const queryClient = useQueryClient();
  const form = useFormSubmit(onSubmit, onSaved);
  const { submit, busy, failure, clearFailure } = form;
  const [name, setName] = useState(initial?.name ?? '');
  const [amount, setAmount] = useState(() =>
    initial?.target_cents ? formatMoney(initial.target_cents) : '',
  );
  const [amountFinished, setAmountFinished] = useState(false);
  const nameField = useRef<ComponentRef<typeof TextInput>>(null);
  const amountField = useRef<ComponentRef<typeof TextInput>>(null);
  const { remember } = useRestoreFocus(busy);

  useEffect(() => {
    nameField.current?.focus();
  }, []);

  /** Ответа на прошлую отправку не было: какие значения сейчас на сервере, неизвестно. */
  const [unsure, setUnsure] = useState(false);

  const input = goalInput(name, amount);
  const unsaved = useUnsavedChanges({
    // Сумма, которую не разобрать, тоже введена человеком.
    changed:
      name.trim() !== (initial?.name ?? '') ||
      parseTarget(amount) !== (initial?.target_cents ?? null),
    sending: form.sending,
    released: form.saved || locked !== null,
  });
  const changed =
    unsure || input?.name !== initial?.name || input?.target_cents !== initial?.target_cents;
  const unknown = failure?.kind === 'unknown';
  // Повтор без правки мог бы создать вторую такую же цель.
  const blocked = locked !== null || (unknown && !initial);

  const save = async () => {
    if (!input || !changed || blocked) return;
    remember([nameField, amountField]);
    const result = await submit(input);
    if (result?.kind === 'refused') onRefused?.(result.error);
    if (result?.kind !== 'unknown') return;
    setUnsure(true);
    void invalidateAfter('goal', queryClient);
  };

  return (
    <FormScreen
      title={title}
      busy={busy}
      error={
        locked !== null
          ? { message: locked }
          : failure && {
              message: unknown ? unknownText : failedText,
              icon: unknown ? 'wifi-slash' : 'warning-circle',
            }
      }
      submitLabel={submitLabel}
      submitDisabled={input === null || !changed}
      submitBlocked={blocked}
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
      <UnsavedDialog {...unsaved} />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  fields: {
    gap: spacing['space-16'],
    paddingTop: spacing['space-12'],
  },
});
