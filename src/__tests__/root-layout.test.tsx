import {
  focusManager,
  useQueryClient as mockUseQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { useTheme as useNavigationTheme } from 'expo-router';
import { requireContext } from 'expo-router/build/testing-library/context-stubs';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { act, Children, isValidElement, useEffect as mockUseEffect, type ReactNode } from 'react';
import { AppState, StyleSheet, useColorScheme } from 'react-native';
import { createRoot } from 'test-renderer';

import { queryClient } from '@/api/queryClient';
import RootLayout from '@/app/_layout';
import { getItem } from '@/lib/storage';
import { STORAGE_KEYS, type ReadResult } from '@/lib/storageKeys';
import { useFontsLoaded as mockUseFontsLoaded } from '@/theme/fonts';

let mockNavigationTheme: ReturnType<typeof useNavigationTheme>;
let mockFontsLoaded: boolean | undefined;
let mockQueryClient: QueryClient | undefined;
let mockScreens: ReactNode;
const mockMounted: string[] = [];

// Настоящему Stack нужен контейнер навигации, а проверяется только переданная ему тема.
jest.mock('expo-router', () => {
  const actual = jest.requireActual('expo-router');
  function MockStack({ children }: { children: ReactNode }) {
    mockNavigationTheme = actual.useTheme();
    mockFontsLoaded = mockUseFontsLoaded();
    mockQueryClient = mockUseQueryClient();
    mockScreens = children;
    mockUseEffect(() => void mockMounted.push('экраны'), []);
    return null;
  }
  return {
    ThemeProvider: actual.ThemeProvider,
    DarkTheme: actual.DarkTheme,
    DefaultTheme: actual.DefaultTheme,
    usePathname: () => '/',
    Stack: Object.assign(MockStack, { Screen: () => null, Protected: () => null }),
  };
});

jest.mock('@/lib/storage', () => ({
  getItem: jest.fn(async () => ({ ok: true, value: null })),
}));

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
const read = jest.mocked(getItem);
/** Чем ответит хранилище по каждому ключу. */
let stored: Partial<Record<string, ReadResult | Promise<ReadResult>>>;

const preventCallsOnImport = jest.mocked(SplashScreen.preventAutoHideAsync).mock.calls.length;
const appStateListeners = jest
  .mocked(AppState.addEventListener)
  .mock.calls.filter(([event]) => event === 'change')
  .map(([, listener]) => listener);

beforeEach(() => {
  stored = {};
  read.mockImplementation(async (key) => stored[key] ?? { ok: true, value: null });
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

type StackChild = { name: string; guard?: boolean; redirectTo?: string; children?: ReactNode };

/** Маршруты и условие, при котором каждый открыт. */
function screensOf(nodes: ReactNode, access = 'всем'): [name: string, access: string][] {
  return Children.toArray(nodes).flatMap((node) => {
    if (!isValidElement<StackChild>(node)) return [];
    const { name, guard, redirectTo, children } = node.props;
    if (guard === undefined) return [[name, access]];
    return screensOf(children, guard ? 'сейчас' : `иначе ${redirectTo}`);
  });
}

test.each([
  [null, 'иначе (auth)', 'сейчас'],
  ['token-1', 'сейчас', 'иначе (tabs)'],
])('токен %s: каждый маршрут описан в Stack и закрыт', async (value, inside, login) => {
  stored[STORAGE_KEYS.token] = { ok: true, value };
  const root = createRoot();
  await act(async () => root.render(<RootLayout />));
  const access = Object.fromEntries(screensOf(mockScreens));
  // Вложенный layout описывает свои маршруты сам, в корне от него только имя папки.
  const files = requireContext(`${process.cwd()}/src/app`)
    .keys()
    .map((file) =>
      file
        .replace(/^\.\//, '')
        .replace(/\.tsx$/, '')
        .replace(/^(\([^/]+\))\/.*$/, '$1'),
    );
  const routes = new Set(files.filter((name) => name !== '_layout'));
  expect(access).toEqual({
    ...Object.fromEntries([...routes].map((name) => [name, inside])),
    '(auth)': login,
    // Витрина компонентов, в готовой сборке она ведёт на «/».
    'dev/components': 'всем',
  });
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

  test.each([
    [['font', 'token', 'theme']],
    [['theme', 'token', 'font']],
    [['token', 'font', 'theme']],
  ])('заставка ждёт шрифт, токен и тему: %j', async (order) => {
    const answers: Record<string, () => void> = {};
    for (const [key, value] of [
      ['token', 'token-1'],
      ['theme', 'dark'],
    ] as const) {
      stored[STORAGE_KEYS[key]] = new Promise((resolve) => {
        answers[key] = () => resolve({ ok: true, value });
      });
    }
    fonts.mockReturnValue([false, null]);
    const { container, render } = await renderLayout();

    for (const step of order) {
      expect(hideSplash).not.toHaveBeenCalled();
      expect(mockFontsLoaded).toBeUndefined();
      const views = container.queryAll(() => true);
      expect(views).toHaveLength(1);
      // Пока тема неизвестна, её цвета нет: мелькнула бы тема устройства.
      const background = StyleSheet.flatten(views[0].props.style).backgroundColor;
      expect(background).toBe(order.indexOf('theme') < order.indexOf(step) ? '#0E1412' : undefined);
      if (step === 'font') fonts.mockReturnValue([true, null]);
      else await act(async () => answers[step]());
      await render();
    }
    expect(mockFontsLoaded).toBe(true);
    expect(hideSplash).toHaveBeenCalledTimes(1);
  });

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
