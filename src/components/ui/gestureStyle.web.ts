/** Иначе браузер заберёт протяжку себе: прокрутит страницу или выделит текст. */
export const dragAreaStyle: object = { touchAction: 'none', userSelect: 'none' };

/** Прокрутка до конца не передаётся странице под панелью. */
export const containedScrollStyle: object = { overscrollBehavior: 'contain' };

/** Браузер прокручивает к самому полю, а рамка вокруг него должна быть видна целиком. */
export const framedFieldStyle: object = { scrollMarginTop: 8, scrollMarginBottom: 8 };
