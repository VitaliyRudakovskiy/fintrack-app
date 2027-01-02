/** Панель уезжает 200 мс, и фокус возвращается на экран: сказанное раньше пропадёт. */
export const AFTER_CLOSE_MS = 400;
/** Тот же текст второй раз браузер не объявит, если область перед этим не побыла пустой. */
const EMPTY_MS = 50;

const HIDDEN =
  'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';

/** Область создаётся заранее: появление самой области программы озвучивания не объявляют. */
function createRegion(): HTMLElement | null {
  // При сборке страниц документа нет.
  if (typeof document === 'undefined') return null;
  const region = document.createElement('div');
  region.id = 'announcer';
  region.setAttribute('aria-live', 'polite');
  region.style.cssText = HIDDEN;
  document.body.appendChild(region);
  return region;
}

const region = createRegion();
let timer: ReturnType<typeof setTimeout> | undefined;

/** Говорит то, чего на экране нет. Новое сообщение заменяет то, которое ещё ждёт. */
export function announce(text: string, delay = 0): void {
  if (!region) return;
  clearTimeout(timer);
  region.textContent = '';
  timer = setTimeout(
    () => {
      region.textContent = text;
    },
    Math.max(delay, EMPTY_MS),
  );
}
