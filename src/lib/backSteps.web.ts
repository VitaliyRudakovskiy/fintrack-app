/**
 * «Назад» браузера закрывает верхнюю панель или окно, а не уводит с экрана. Каждое открытое окно
 * держит в истории свой шаг с адресом и id экрана под ним, и роутер об этих шагах не знает.
 */
const STEP = 'window';
/** Ответа на свой go браузер может и не прислать, например если переходов было слишком много. */
const GO_TIMEOUT_MS = 500;

type OpenWindow = { close: () => void };

const { history } = window;
const native = {
  push: history.pushState.bind(history),
  replace: history.replaceState.bind(history),
  go: history.go.bind(history),
};

/** Снизу вверх. */
let windows: OpenWindow[] = [];
/** id экрана, над которым они открыты: его шагам даёт роутер. */
let screenId: unknown;
/** Идёт свой go, его popstate роутеру не показываем. */
let moving: ReturnType<typeof setTimeout> | null = null;
/** Команды роутера ждут, пока шаги окон не уйдут: иначе новый экран лёг бы поверх них. */
let waiting: (() => void)[] = [];

/** Сколько шагов окон под ногами; переживает перезагрузку страницы. */
const depth = (): number => history.state?.[STEP] ?? 0;

function runWaiting(): void {
  const commands = waiting;
  waiting = [];
  for (const command of commands) command();
}

function stopMoving(): void {
  if (moving) clearTimeout(moving);
  moving = null;
}

/** Приводит число шагов к числу открытых окон. */
function sync(): void {
  if (moving) return;
  const extra = depth() - windows.length;
  if (extra > 0) {
    moving = setTimeout(() => {
      stopMoving();
      runWaiting();
    }, GO_TIMEOUT_MS);
    native.go(-extra);
    return;
  }
  for (let step = depth() + 1; step <= windows.length; step += 1) {
    native.push({ ...history.state, [STEP]: step }, '');
  }
  if (depth() === 0) runWaiting();
}

function onPopState(event: PopStateEvent): void {
  if (moving) {
    stopMoving();
    event.stopImmediatePropagation();
    sync();
    return;
  }
  if (windows.length === 0) {
    // «Вперёд» на шаг уже закрытого окна.
    if (depth() > 0) sync();
    return;
  }
  if (history.state?.id !== screenId) {
    // Ушли дальше окон: этот шаг обработает роутер.
    windows = [];
    waiting = [];
    return;
  }
  event.stopImmediatePropagation();
  for (const { close } of windows.slice(depth()).reverse()) close();
  // Окно могло остаться открытым: в нём идёт запрос.
  setTimeout(sync);
}

/** Переход на другой экран: окна прежнего своих шагов больше не держат. */
function afterSteps(command: () => void): void {
  waiting.push(command);
  windows = [];
  sync();
}

history.pushState = (...args) => afterSteps(() => native.push(...args));
history.go = (...args) => afterSteps(() => native.go(...args));
history.replaceState = (...args) => {
  // Запись экрана лежит под шагами окон, обновить её можно, только вернувшись к ней.
  waiting.push(() => native.replace(...args));
  sync();
};

// capture: раньше роутера.
window.addEventListener('popstate', onPopState, true);
// Страницу перезагрузили с открытым окном: после загрузки его нет, а шаг остался.
sync();

/** Пока не вызван возвращённый сброс, «Назад» вызывает close верхнего окна и остаётся на экране. */
export function holdBack(close: () => void): () => void {
  const opened = { close };
  if (windows.length === 0) screenId = history.state?.id;
  windows.push(opened);
  sync();
  return () => {
    if (!windows.includes(opened)) return;
    windows = windows.filter((item) => item !== opened);
    sync();
  };
}
