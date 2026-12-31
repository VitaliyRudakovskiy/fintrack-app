import { useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';

import type { MoneyKey } from '@/lib/money';

const KEYS: Readonly<Record<string, MoneyKey>> = {
  '0': '0',
  '1': '1',
  '2': '2',
  '3': '3',
  '4': '4',
  '5': '5',
  '6': '6',
  '7': '7',
  '8': '8',
  '9': '9',
  ',': ',',
  '.': ',',
  Backspace: 'backspace',
};

function isTextInput(target: EventTarget | null): boolean {
  const { tagName, isContentEditable } = (target ?? {}) as Partial<HTMLElement>;
  return tagName === 'INPUT' || tagName === 'TEXTAREA' || isContentEditable === true;
}

/** Ввод суммы с физической клавиатуры, пока экран открыт. */
export function useKeypadKeyboard(onKey: (key: MoneyKey) => void, disabled: boolean): void {
  const active = useIsFocused() && !disabled;
  const press = useEffectEvent(onKey);

  useEffect(() => {
    if (!active) return;

    const listen = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      if (isTextInput(event.target) || !Object.hasOwn(KEYS, event.key)) return;
      press(KEYS[event.key]);
    };
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, [active]);
}
