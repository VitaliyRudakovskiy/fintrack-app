/** Вместо содержимого озвучивается подпись. */
export function spokenProps(label: string): object {
  return { accessible: true, 'aria-label': label };
}
