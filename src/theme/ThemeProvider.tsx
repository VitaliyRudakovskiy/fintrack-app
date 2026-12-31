import { createContext, use, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { palettes, type ColorScheme, type Palette } from './colors';
import { useDocumentColorScheme } from './documentTheme';

export type ThemeMode = 'system' | ColorScheme;

type Theme = {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  scheme: ColorScheme;
  colors: Palette;
};

const ThemeContext = createContext<Theme | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>('system');
  const deviceScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const scheme = mode === 'system' ? deviceScheme : mode;

  useDocumentColorScheme(scheme);

  const theme = useMemo(
    () => ({ mode, setMode, scheme, colors: palettes[scheme] }),
    [mode, scheme],
  );

  return <ThemeContext value={theme}>{children}</ThemeContext>;
}

export function useTheme(): Theme {
  const theme = use(ThemeContext);
  if (!theme) {
    throw new Error('useTheme вызван вне ThemeProvider');
  }
  return theme;
}
