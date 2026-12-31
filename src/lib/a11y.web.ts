/** Признак выбора для кнопки: aria-selected у роли button браузеры не озвучивают. */
export function selectionProps(selected: boolean): object {
  return { 'aria-pressed': selected };
}
