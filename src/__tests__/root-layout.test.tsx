import { useTheme as useNavigationTheme } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { act } from 'react';
import { useColorScheme } from 'react-native';
import { createRoot } from 'test-renderer';

import RootLayout from '@/app/_layout';

let mockNavigationTheme: ReturnType<typeof useNavigationTheme>;

// Настоящему Stack нужен контейнер навигации, а проверяется только переданная ему тема.
jest.mock('expo-router', () => {
  const actual = jest.requireActual('expo-router');
  return {
    ThemeProvider: actual.ThemeProvider,
    DarkTheme: actual.DarkTheme,
    DefaultTheme: actual.DefaultTheme,
    Stack: function MockStack() {
      mockNavigationTheme = actual.useTheme();
      return null;
    },
  };
});

jest.mock('expo-status-bar', () => ({ StatusBar: jest.fn(() => null) }));

const deviceScheme = jest.mocked(useColorScheme);

afterEach(() => {
  deviceScheme.mockReturnValue('light');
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
