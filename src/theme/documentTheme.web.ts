import { useLayoutEffect } from 'react';

import type { ThemeMode } from './ThemeProvider';

/**
 * Фон страницы и цвет того, что рисует сам браузер, задают стили public/index.html по data-theme.
 * До загрузки приложения атрибут ставит скрипт оттуда же, поэтому пока выбор не прочитан, он верен.
 */
export function useDocumentTheme(mode: ThemeMode, loaded: boolean): void {
  useLayoutEffect(() => {
    if (!loaded) return;
    const { dataset } = document.documentElement;
    if (mode === 'system') delete dataset.theme;
    else dataset.theme = mode;
  }, [mode, loaded]);
}
