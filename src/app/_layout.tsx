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
import { SnackbarProvider } from '@/components/ui/Snackbar';
import { setupAppFocus } from '@/lib/appFocus';
import { FontsLoadedContext, fontMap } from '@/theme/fonts';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

SplashScreen.preventAutoHideAsync();
setupAppFocus();

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <RootNavigator />
      </ThemeProvider>
    </QueryClientProvider>
  );
}

function RootNavigator() {
  const { scheme, colors } = useTheme();
  const [fontsLoaded, fontsError] = useFonts(fontMap);
  const ready = fontsLoaded || fontsError !== null;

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
    return <View style={[styles.loading, { backgroundColor: colors.bg }]} />;
  }

  return (
    <FontsLoadedContext value={fontsLoaded}>
      <NavigationThemeProvider value={navigationTheme}>
        {/* Не auto: он смотрит на схему устройства, а не на выбранный режим.
            Стоит до экранов: из нескольких StatusBar действует последний. */}
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <SnackbarProvider>
          <Stack screenOptions={{ headerShown: false }} />
        </SnackbarProvider>
      </NavigationThemeProvider>
    </FontsLoadedContext>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
  },
});
