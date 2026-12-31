import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { login } from '@/api/auth';
import { useSession } from '@/api/session';
import { FormContainer } from '@/components/auth/FormContainer';
import { useRevealOnKeyboard } from '@/components/auth/useRevealOnKeyboard';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { LayerStack, MoneyLayer } from '@/components/ui/MoneyLayer';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { spacing } from '@/theme/layout';

const TOP = 80;
/** Видимая полоса пустого слоя. */
const STRIP = 28;
/** Крупнее название не помещается в экран 360. */
const NAME_MAX_SCALE = 1.4;

export default function LoginScreen() {
  const { signIn } = useSession();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  // Второе нажатие может прийти раньше перерисовки.
  const sending = useRef(false);
  const passwordField = useRef<ComponentRef<typeof TextInput>>(null);
  const button = useRef<ComponentRef<typeof View>>(null);
  useRevealOnKeyboard(button);

  const filled = name.trim() !== '' && password !== '';

  const submit = async () => {
    if (!filled || sending.current) return;
    sending.current = true;
    setLoading(true);
    try {
      // Не useMutation: пароль остался бы в кэше мутаций.
      const { token, profile } = await login({ login: name.trim(), password });
      // На «Главную» переводит Stack.Protected.
      await signIn(token, profile);
    } catch {
      // Тексты ошибок добавит FIN-63, пока форма просто снова доступна.
    } finally {
      sending.current = false;
      setLoading(false);
    }
  };

  return (
    <Screen scroll topColor="personal">
      <LayerStack fill>
        <MoneyLayer tone="personal">
          <View style={styles.hero}>
            <AppText variant="amountHero" color="on-personal" maxScale={NAME_MAX_SCALE}>
              FinTrack
            </AppText>
            <AppText variant="bodyText" color="on-personal-2">
              Общий учёт денег для двоих
            </AppText>
          </View>
        </MoneyLayer>
        <MoneyLayer tone="savings">
          <View style={styles.strip} />
        </MoneyLayer>
        <MoneyLayer tone="goal">
          <View style={styles.strip} />
        </MoneyLayer>
        <MoneyLayer tone="surface">
          <FormContainer style={styles.form}>
            <AppText variant="title" accessibilityRole="header">
              Вход
            </AppText>
            <View style={styles.fields}>
              <TextField
                label="Логин"
                value={name}
                onChangeText={setName}
                autoComplete="username"
                returnKeyType="next"
                onSubmitEditing={() => passwordField.current?.focus()}
                disabled={loading}
              />
              <TextField
                ref={passwordField}
                label="Пароль"
                value={password}
                onChangeText={setPassword}
                secure
                autoComplete="current-password"
                returnKeyType="done"
                onSubmitEditing={submit}
                disabled={loading}
              />
            </View>
            <View ref={button} testID="login-submit" style={styles.button}>
              <Button
                title="Войти"
                fullWidth
                disabled={!filled}
                loading={loading}
                onPress={submit}
              />
            </View>
            <AppText variant="caption" color="ink-3">
              Аккаунт создаёт администратор. Если забыли пароль, попросите его сбросить.
            </AppText>
          </FormContainer>
        </MoneyLayer>
      </LayerStack>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    gap: spacing['space-4'],
    paddingTop: TOP,
    paddingBottom: spacing['space-32'],
    paddingHorizontal: spacing['space-20'],
  },
  strip: {
    height: STRIP,
  },
  form: {
    paddingTop: STRIP,
    paddingBottom: spacing['space-20'],
    paddingHorizontal: spacing['space-20'],
  },
  fields: {
    gap: spacing['space-16'],
    marginTop: spacing['space-16'],
  },
  button: {
    marginVertical: spacing['space-20'],
  },
});
