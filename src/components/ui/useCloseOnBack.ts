import { useEffect, useRef } from 'react';

import { holdBack } from '@/lib/backSteps';

/** «Назад» браузера закрывает открытое окно вместо ухода с экрана. */
export function useCloseOnBack(open: boolean, close: () => void): void {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => (open ? holdBack(() => latest.current()) : undefined), [open]);
}
