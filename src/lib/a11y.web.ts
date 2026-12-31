/** Признак выбора для кнопки: aria-selected у роли button браузеры не озвучивают. */
export function selectionProps(selected: boolean): object {
  return { 'aria-pressed': selected };
}

/** Строка с признаком выбора, которая не нажимается: aria-selected без роли браузеры не читают. */
export function spokenSelectedProps(label: string): object {
  return { role: 'img', 'aria-label': `${label}, выбрано` };
}

type Host = Pick<Element, 'setAttribute' | 'removeAttribute'> | null;

const block = (node: Host) => node?.setAttribute('aria-disabled', 'true');
const unblock = (node: Host) => node?.removeAttribute('aria-disabled');

/**
 * Кнопка временно не нажимается, но остаётся в фокусе. Нажатия пропускает сам компонент.
 * Через ref, потому что свойство aria-disabled Pressable затирает своим disabled,
 * а View превращает его в настоящий disabled, и фокус пропадает.
 */
export function blockedProps(blocked: boolean): object {
  return { ref: blocked ? block : unblock };
}
