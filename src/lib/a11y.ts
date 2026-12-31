/** Признак выбора для кнопки. */
export function selectionProps(selected: boolean): object {
  return { 'aria-selected': selected };
}
