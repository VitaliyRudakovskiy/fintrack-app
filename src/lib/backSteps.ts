/** Нужен только браузеру: на Android «Назад» закрывает окно через onRequestClose. */
export const holdBack =
  (_close: () => void): (() => void) =>
  () => {};
