import { useEffect, useRef } from 'react';

import { announce } from '@/lib/announce';
import { parseMoney, spokenMoney } from '@/lib/money';

const PAUSE_MS = 500;

/** Озвучивает набранную сумму, когда набор остановился: после каждой цифры было бы слишком часто. */
export function useSpokenAmount(): (text: string) => void {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (text) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => announce(spokenMoney(parseMoney(text) ?? 0)), PAUSE_MS);
  };
}
