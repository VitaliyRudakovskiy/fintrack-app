import { useRef, useState, type ComponentProps, type ComponentRef } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { TextField } from '@/components/ui/TextField';
import { spacing } from '@/theme/layout';

import type { DemoSection } from './types';

type FieldProps = Omit<ComponentProps<typeof TextField>, 'value' | 'onChangeText'>;

function Field({ initial = '', ...props }: FieldProps & { initial?: string }) {
  const [value, setValue] = useState(initial);
  return <TextField {...props} value={value} onChangeText={setValue} />;
}

function TextFieldDemo() {
  const password = useRef<ComponentRef<typeof TextInput>>(null);
  const [submits, setSubmits] = useState(0);

  return (
    <View style={styles.list}>
      <AppText variant="headline">Вход</AppText>
      <Field
        label="Логин"
        initial="anna"
        autoComplete="username"
        returnKeyType="next"
        onSubmitEditing={() => password.current?.focus()}
      />
      <Field
        ref={password}
        label="Пароль"
        initial="fintrack25"
        secure
        autoComplete="current-password"
        returnKeyType="done"
        onSubmitEditing={() => setSubmits((count) => count + 1)}
      />
      <AppText variant="caption">{`Отправок: ${submits}`}</AppText>

      <AppText variant="headline">Состояния</AppText>
      <Field label="Название" placeholder="Например, отпуск" maxLength={50} />
      <Field label="Название" initial="Ноутбук" maxLength={50} />
      <Field
        label="Сколько накопить, BYN"
        initial="1200,00"
        keyboardType="decimal-pad"
        hint="Сумму можно не указывать. Накопить больше тоже можно."
      />
      <Field label="Название" placeholder="Например, отпуск" error="Введите название" />
      <Field label="Пароль" initial="fintrack25" secure error="Неверный логин или пароль" />
      <Field label="Название" initial="Ноутбук" disabled />
      <Field label="Пароль" initial="fintrack25" secure disabled />
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing['space-16'],
  },
});

const section: DemoSection = { id: 'text-field', title: 'TextField', Component: TextFieldDemo };
export default section;
