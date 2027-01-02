import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useColorScheme } from 'react-native';

import { getItem, setItem } from '@/lib/storage';
import { STORAGE_KEYS } from '@/lib/storageKeys';

import { palettes, type ColorScheme, type Palette } from './colors';
import { useDocumentColorScheme } from './documentTheme';

export type ThemeMode = 'system' | ColorScheme;

type Theme = {
  mode: ThemeMode;
  /** Применяет выбор сразу и запоминает его на устройстве. */
  setMode: (mode: ThemeMode) => void;
  /** false: сохранённый выбор ещё читается, mode и цвета могут быть не теми. */
  loaded: boolean;
  scheme: ColorScheme;
  colors: Palette;
};

const MODES: readonly string[] = ['system', 'light', 'dark'] satisfies ThemeMode[];
const isMode = (value: string | null): value is ThemeMode =>
  value !== null && MODES.includes(value);

/** По очереди: победить должен последний выбор. */
let lastWrite: Promise<unknown> = Promise.resolve();

const ThemeContext = createContext<Theme | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, showMode] = useState<ThemeMode>('system');
  const [loaded, setLoaded] = useState(false);
  const deviceScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const scheme = mode === 'system' ? deviceScheme : mode;

  useDocumentColorScheme(scheme);

  useEffect(() => {
    let active = true;
    void getItem(STORAGE_KEYS.theme).then((result) => {
      if (!active) return;
      if (result.ok && isMode(result.value)) showMode(result.value);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Не сохранился: выбор действует до перезапуска.
  const setMode = useCallback((next: ThemeMode) => {
    showMode(next);
    lastWrite = lastWrite.then(() => setItem(STORAGE_KEYS.theme, next));
  }, []);

  const theme = useMemo(
    () => ({ mode, setMode, loaded, scheme, colors: palettes[scheme] }),
    [mode, setMode, loaded, scheme],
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
