/** Признак выбора для кнопки. */
export function selectionProps(selected: boolean): object {
  return { 'aria-selected': selected };
}

/** Строка с признаком выбора, которая не нажимается: вместо содержимого озвучивается подпись. */
export function spokenSelectedProps(label: string): object {
  return { accessible: true, 'aria-label': label, 'aria-selected': true };
}

/** Кнопка временно не нажимается, но остаётся в фокусе. Нажатия пропускает сам компонент. */
export function blockedProps(blocked: boolean): object {
  return { 'aria-disabled': blocked };
}
