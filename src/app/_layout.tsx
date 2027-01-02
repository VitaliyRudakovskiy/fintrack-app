import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider as NavigationThemeProvider,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { queryClient } from '@/api/queryClient';
import { SessionProvider, useSession } from '@/api/session';
import { PendingOperationGate } from '@/components/operation/PendingOperationGate';
import { SnackbarProvider, useSnackbar } from '@/components/ui/Snackbar';
import { setupAppFocus } from '@/lib/appFocus';
import { clearCreatedCategory } from '@/lib/createdCategory';
// Раньше роутера: после перезагрузки с открытой панелью её шаг истории надо убрать первым.
import '@/lib/backSteps';
import { FontsLoadedContext, fontMap } from '@/theme/fonts';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

/** Под экраном, открытым по прямой ссылке, лежит «Главная». */
export const unstable_settings = { anchor: '(tabs)' };

const FORM = { animation: 'slide_from_bottom' } as const;
const VIEW = { animation: 'slide_from_right' } as const;

SplashScreen.preventAutoHideAsync();
setupAppFocus();

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <SessionProvider>
          <RootNavigator />
        </SessionProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

function RootNavigator() {
  const { scheme, colors, loaded: themeLoaded } = useTheme();
  const { status } = useSession();
  const [fontsLoaded, fontsError] = useFonts(fontMap);
  // Без этого до ответа хранилища мелькнул бы вход, «Главная» или другая тема.
  const ready = (fontsLoaded || fontsError !== null) && status !== 'loading' && themeLoaded;
  const signedIn = status === 'signedIn';

  useEffect(() => {
    if (ready) {
      SplashScreen.hideAsync();
    }
  }, [ready]);

  const navigationTheme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        background: colors.bg,
        card: colors.surface,
        text: colors.ink,
        border: colors.line,
        primary: colors.primary,
      },
    };
  }, [scheme, colors]);

  if (!ready) {
    // Выбранная тема ещё неизвестна: под прозрачной заглушкой заставка или фон страницы.
    return <View style={[styles.loading, themeLoaded && { backgroundColor: colors.bg }]} />;
  }

  return (
    <FontsLoadedContext value={fontsLoaded}>
      <NavigationThemeProvider value={navigationTheme}>
        {/* Не auto: он смотрит на схему устройства, а не на выбранный режим.
            Стоит до экранов: из нескольких StatusBar действует последний. */}
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <SnackbarProvider>
          <ForgetOnSignOut />
          <Stack screenOptions={{ headerShown: false, title: 'FinTrack' }}>
            {/* Новый маршрут добавлять внутрь Protected: вне его он открыт и без входа. */}
            <Stack.Protected guard={signedIn} redirectTo="(auth)">
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="operation/new" options={FORM} />
              <Stack.Screen name="deposit" options={FORM} />
              <Stack.Screen name="opening-balance" options={FORM} />
              <Stack.Screen name="savings/deposits" options={VIEW} />
              <Stack.Screen name="goals/new" options={FORM} />
              <Stack.Screen name="goals/closed" options={VIEW} />
              <Stack.Screen name="goals/[id]/index" options={VIEW} />
              <Stack.Screen name="goals/[id]/edit" options={FORM} />
              <Stack.Screen name="goals/[id]/deposits" options={VIEW} />
              <Stack.Screen name="profile" options={VIEW} />
              <Stack.Screen name="categories/index" options={VIEW} />
              <Stack.Screen name="categories/new" options={FORM} />
              <Stack.Screen name="categories/[id]" options={FORM} />
              <Stack.Screen name="categories/presets" options={FORM} />
              <Stack.Screen name="+not-found" />
            </Stack.Protected>
            <Stack.Protected guard={!signedIn} redirectTo="(tabs)">
              <Stack.Screen name="(auth)" />
            </Stack.Protected>
            <Stack.Screen name="dev/components" />
          </Stack>
          {signedIn ? <PendingOperationGate /> : null}
        </SnackbarProvider>
      </NavigationThemeProvider>
    </FontsLoadedContext>
  );
}

/** Живёт над экранами и иначе досталось бы следующему человеку: сообщение и новая категория. */
function ForgetOnSignOut() {
  const { status } = useSession();
  const { hide } = useSnackbar();
  useEffect(() => {
    if (status !== 'signedOut') return;
    hide();
    clearCreatedCategory();
  }, [status, hide]);
  return null;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
  },
});
