import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { login } from '@/api/auth';
import { ApiError } from '@/api/client';
import { useSession } from '@/api/session';
import { useSlowRequest } from '@/api/slowRequests';
import { FormContainer } from '@/components/auth/FormContainer';
import { useRevealOnKeyboard } from '@/components/auth/useRevealOnKeyboard';
import { useRestoreFocus } from '@/components/form/useRestoreFocus';
import { WakingNotice } from '@/components/status/WakingNotice';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { LayerStack, MoneyLayer } from '@/components/ui/MoneyLayer';
import { Screen } from '@/components/ui/Screen';
import { useSnackbar } from '@/components/ui/Snackbar';
import { TextField } from '@/components/ui/TextField';
import { loginError, type LoginError } from '@/lib/loginError';
import { spacing } from '@/theme/layout';

const TOP = 80;
/** Видимая полоса пустого слоя. */
const STRIP = 28;
/** Крупнее название не помещается в экран 360. */
const NAME_MAX_SCALE = 1.4;
const EXPIRED: LoginError = { message: 'Войдите снова', icon: 'warning-circle' };

export default function LoginScreen() {
  const { signIn, expired } = useSession();
  const { hide } = useSnackbar();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(expired ? EXPIRED : null);
  // Второе нажатие может прийти раньше перерисовки.
  const sending = useRef(false);
  const nameField = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordField = useRef<ComponentRef<typeof TextInput>>(null);
  const { remember, moveTo } = useRestoreFocus(loading);
  const visible = useRef<ComponentRef<typeof View>>(null);
  useRevealOnKeyboard(visible, error);

  const waking = useSlowRequest() && loading;
  // «Отменить» из прошлого сеанса уже не сработает.
  useEffect(hide, [hide]);

  const filled = name.trim() !== '' && password !== '';

  const submit = async () => {
    if (!filled || sending.current) return;
    sending.current = true;
    remember([nameField, passwordField]);
    setLoading(true);
    setError(null);
    try {
      // Не useMutation: пароль остался бы в кэше мутаций.
      const { token, profile } = await login({ login: name.trim(), password });
      // На «Главную» переводит Stack.Protected.
      await signIn(token, profile);
    } catch (reason) {
      setError(loginError(reason));
      if (reason instanceof ApiError && reason.status === 401) {
        setPassword('');
        moveTo(passwordField);
      }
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
                ref={nameField}
                label="Логин"
                value={name}
                onChangeText={(text) => {
                  setName(text);
                  setError(null);
                }}
                autoComplete="username"
                returnKeyType="next"
                onSubmitEditing={() => passwordField.current?.focus()}
                disabled={loading}
              />
              {/* Над клавиатурой нужны все трое: поле, ошибка и кнопка. */}
              <View ref={visible} testID="login-visible">
                <TextField
                  ref={passwordField}
                  label="Пароль"
                  placeholder="Введите пароль"
                  value={password}
                  onChangeText={(text) => {
                    setPassword(text);
                    setError(null);
                  }}
                  secure
                  autoComplete="current-password"
                  returnKeyType="done"
                  onSubmitEditing={submit}
                  disabled={loading}
                />
                {error ? (
                  <View style={styles.notice}>
                    <ErrorBanner {...error} />
                  </View>
                ) : null}
                <WakingNotice visible={waking && !error} style={styles.notice} />
                <View style={error || waking ? styles.buttonAfterNotice : styles.button}>
                  <Button
                    title="Войти"
                    fullWidth
                    disabled={!filled}
                    loading={loading}
                    onPress={submit}
                  />
                </View>
              </View>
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
  notice: {
    paddingTop: spacing['space-16'],
  },
  button: {
    paddingVertical: spacing['space-20'],
  },
  buttonAfterNotice: {
    paddingTop: spacing['space-16'],
    paddingBottom: spacing['space-20'],
  },
});
