import {
  focusManager,
  useQueryClient as mockUseQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { useTheme as useNavigationTheme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { act, useEffect as mockUseEffect } from 'react';
import { AppState, StyleSheet, useColorScheme } from 'react-native';
import { createRoot } from 'test-renderer';

import { queryClient } from '@/api/queryClient';
import RootLayout from '@/app/_layout';
import { useFontsLoaded as mockUseFontsLoaded } from '@/theme/fonts';

let mockNavigationTheme: ReturnType<typeof useNavigationTheme>;
let mockFontsLoaded: boolean | undefined;
let mockQueryClient: QueryClient | undefined;
const mockMounted: string[] = [];

// Настоящему Stack нужен контейнер навигации, а проверяется только переданная ему тема.
jest.mock('expo-router', () => {
  const actual = jest.requireActual('expo-router');
  return {
    ThemeProvider: actual.ThemeProvider,
    DarkTheme: actual.DarkTheme,
    DefaultTheme: actual.DefaultTheme,
    Stack: function MockStack() {
      mockNavigationTheme = actual.useTheme();
      mockFontsLoaded = mockUseFontsLoaded();
      mockQueryClient = mockUseQueryClient();
      mockUseEffect(() => void mockMounted.push('экраны'), []);
      return null;
    },
  };
});

jest.mock('expo-status-bar', () => ({
  StatusBar: jest.fn(function MockStatusBar() {
    mockUseEffect(() => void mockMounted.push('статус-бар'), []);
    return null;
  }),
}));

jest.mock('expo-font', () => ({ useFonts: jest.fn(() => [true, null]) }));

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(async () => true),
  hideAsync: jest.fn(async () => {}),
}));

const deviceScheme = jest.mocked(useColorScheme);
const fonts = jest.mocked(useFonts);
const hideSplash = jest.mocked(SplashScreen.hideAsync);

const preventCallsOnImport = jest.mocked(SplashScreen.preventAutoHideAsync).mock.calls.length;
const appStateListeners = jest
  .mocked(AppState.addEventListener)
  .mock.calls.filter(([event]) => event === 'change')
  .map(([, listener]) => listener);

beforeEach(() => {
  mockFontsLoaded = undefined;
  hideSplash.mockClear();
});

afterEach(() => {
  deviceScheme.mockReturnValue('light');
  fonts.mockReturnValue([true, null]);
});

test('навигатор и статус-бар меняются вместе со схемой устройства', async () => {
  const root = createRoot();
  const render = () => act(async () => root.render(<RootLayout />));

  deviceScheme.mockReturnValue('light');
  await render();
  expect(mockNavigationTheme).toMatchObject({
    dark: false,
    colors: {
      background: '#F0F3F1',
      card: '#FFFFFF',
      text: '#14211D',
      border: '#D8DFDB',
      primary: '#1B4D3E',
    },
  });
  expect(jest.mocked(StatusBar).mock.lastCall?.[0]).toMatchObject({ style: 'dark' });

  deviceScheme.mockReturnValue('dark');
  await render();
  expect(mockNavigationTheme).toMatchObject({
    dark: true,
    colors: {
      background: '#0E1412',
      card: '#18201D',
      text: '#ECF2EF',
      border: '#2D3934',
      primary: '#8CD1B2',
    },
  });
  expect(jest.mocked(StatusBar).mock.lastCall?.[0]).toMatchObject({ style: 'light' });
});

test('общий StatusBar подключается раньше экранов: действует последний', async () => {
  mockMounted.length = 0;
  const root = createRoot();
  await act(async () => root.render(<RootLayout />));
  expect(mockMounted).toEqual(['статус-бар', 'экраны']);
});

test('экраны внутри Stack получают общий клиент запросов', async () => {
  const root = createRoot();
  await act(async () => root.render(<RootLayout />));
  expect(mockQueryClient).toBe(queryClient);
});

test('при запуске подключается слежение за возвратом в приложение', () => {
  appStateListeners.forEach((listener) => listener('background'));
  expect(focusManager.isFocused()).toBe(false);
  appStateListeners.forEach((listener) => listener('active'));
  expect(focusManager.isFocused()).toBe(true);
});

describe('загрузка шрифта', () => {
  async function renderLayout() {
    const root = createRoot();
    const render = () => act(async () => root.render(<RootLayout />));
    await render();
    return { container: root.container, render };
  }

  test('загружаются четыре начертания Golos Text', async () => {
    await renderLayout();
    expect(Object.keys(fonts.mock.lastCall?.[0] ?? {})).toEqual([
      'GolosText_400Regular',
      'GolosText_500Medium',
      'GolosText_600SemiBold',
      'GolosText_700Bold',
    ]);
  });

  test.each([
    ['light', '#F0F3F1'],
    ['dark', '#0E1412'],
  ] as const)(
    'пока шрифт грузится, в схеме %s виден только фон %s и держится заставка',
    async (scheme, background) => {
      deviceScheme.mockReturnValue(scheme);
      fonts.mockReturnValue([false, null]);
      const { container } = await renderLayout();

      expect(preventCallsOnImport).toBe(1);
      expect(hideSplash).not.toHaveBeenCalled();
      expect(mockFontsLoaded).toBeUndefined();
      const views = container.queryAll(() => true);
      expect(views).toHaveLength(1);
      expect(views[0].children).toHaveLength(0);
      expect(StyleSheet.flatten(views[0].props.style)).toMatchObject({
        flex: 1,
        backgroundColor: background,
      });
    },
  );

  test('после загрузки виден экран, заставка скрывается один раз', async () => {
    fonts.mockReturnValue([false, null]);
    const { render } = await renderLayout();

    fonts.mockReturnValue([true, null]);
    await render();
    await render();
    expect(mockFontsLoaded).toBe(true);
    expect(hideSplash).toHaveBeenCalledTimes(1);
  });

  test('при ошибке загрузки экран открывается с системным шрифтом', async () => {
    fonts.mockReturnValue([false, new Error('ERR_DOWNLOAD')]);
    await renderLayout();
    expect(mockFontsLoaded).toBe(false);
    expect(hideSplash).toHaveBeenCalledTimes(1);
  });
});
