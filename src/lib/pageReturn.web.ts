/**
 * «Назад» может вернуть страницу из памяти браузера такой, какой её оставили: код заново не
 * запускается, а хранилище за это время могла изменить другая страница приложения.
 */
export function onPageReturn(listener: () => void): () => void {
  const onShow = (event: PageTransitionEvent) => {
    if (event.persisted) listener();
  };
  window.addEventListener('pageshow', onShow);
  return () => window.removeEventListener('pageshow', onShow);
}
