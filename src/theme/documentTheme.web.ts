import { useLayoutEffect } from 'react';

import type { ColorScheme } from './colors';

/** Полосы прокрутки и другие части страницы, которые рисует сам браузер, берут цвет отсюда. */
export function useDocumentColorScheme(scheme: ColorScheme): void {
  useLayoutEffect(() => {
    document.documentElement.style.colorScheme = scheme;
  }, [scheme]);
}
