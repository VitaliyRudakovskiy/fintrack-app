/** Без роли браузеры не читают aria-label у div. */
export function spokenProps(label: string): object {
  return { role: 'img', 'aria-label': label };
}
