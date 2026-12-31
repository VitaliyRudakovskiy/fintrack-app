type VisibleArea = Pick<VisualViewport, 'height' | 'offsetTop' | 'scale'>;

/** Сколько пикселей снизу страницы закрывает экранная клавиатура. */
export function keyboardInset(pageHeight: number, visible: VisibleArea): number {
  // Увеличенная пальцами страница видна не целиком и без клавиатуры.
  const visibleHeight = visible.height * visible.scale;
  return Math.max(0, Math.floor(pageHeight - visibleHeight - visible.offsetTop));
}
