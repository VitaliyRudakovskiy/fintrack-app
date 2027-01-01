/** Страницу браузер возвращает только в вебе. */
export function onPageReturn(_listener: () => void): () => void {
  return () => {};
}
