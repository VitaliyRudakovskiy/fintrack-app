import type { MoneyKey } from '@/lib/money';

/** Физическая клавиатура поддерживается только в вебе. */
export function useKeypadKeyboard(_onKey: (key: MoneyKey) => void, _disabled: boolean): void {}
