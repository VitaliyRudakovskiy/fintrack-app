/** Иначе браузер заберёт протяжку себе: прокрутит страницу или выделит текст. */
export const dragAreaStyle: object = { touchAction: 'none', userSelect: 'none' };

/** Прокрутка до конца не передаётся странице под панелью. */
export const containedScrollStyle: object = { overscrollBehavior: 'contain' };
