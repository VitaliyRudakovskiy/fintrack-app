type State = { id: string; window?: number };
type Listener = (event: { stopImmediatePropagation: () => void }) => void;

const GO_MS = 10;

/** История браузера: go срабатывает позже, pushState срезает шаги впереди. */
function createBrowser(entries: State[]) {
  const listeners: { listener: Listener; capture: boolean }[] = [];
  const browser = {
    entries,
    index: entries.length - 1,
    /** Браузер проглотил переход. */
    stuck: false,
    history: {
      get state() {
        return browser.entries[browser.index];
      },
      pushState(state: State) {
        browser.entries = [...browser.entries.slice(0, browser.index + 1), state];
        browser.index += 1;
      },
      replaceState(state: State) {
        browser.entries[browser.index] = state;
      },
      go(delta: number) {
        if (!browser.stuck) setTimeout(() => browser.move(delta), GO_MS);
      },
    },
    move(delta: number) {
      const next = browser.index + delta;
      if (next < 0 || next >= browser.entries.length) return;
      browser.index = next;
      let stopped = false;
      const event = { stopImmediatePropagation: () => void (stopped = true) };
      for (const { listener } of [...listeners].sort((a, b) => +b.capture - +a.capture)) {
        if (!stopped) listener(event);
      }
    },
    addEventListener: (_type: string, listener: Listener, capture = false) =>
      void listeners.push({ listener, capture }),
  };
  return browser;
}

const originals = { history: globalThis.history, add: globalThis.addEventListener };
let browser: ReturnType<typeof createBrowser>;
/** Шаги, о которых узнал роутер. */
let routed: string[];
let holdBack: (close: () => void) => () => void;

function load(entries: State[]) {
  browser = createBrowser(entries);
  Object.assign(globalThis, {
    history: browser.history,
    addEventListener: browser.addEventListener,
  });
  routed = [];
  browser.addEventListener('popstate', () => void routed.push(browser.history.state.id));
  jest.isolateModules(() => {
    ({ holdBack } = jest.requireActual('@/lib/backSteps.web'));
  });
}

const settle = () => jest.advanceTimersByTime(1000);
const back = () => {
  browser.move(-1);
  jest.advanceTimersByTime(0);
};
/** Окно, которое закрывается по просьбе. */
function open(closes = true) {
  const close = jest.fn(() => {
    if (closes) release();
  });
  const release = holdBack(close);
  return { close, release };
}
const ids = () => browser.entries.map(({ id, window: step }) => (step ? `${id}+${step}` : id));
const HOME = { id: 'home' };
const FORM = { id: 'form' };

beforeEach(() => {
  jest.useFakeTimers();
  load([HOME, FORM]);
});

afterEach(() => {
  jest.useRealTimers();
  Object.assign(globalThis, { history: originals.history, addEventListener: originals.add });
});

test('«Назад» закрывает окно и остаётся на экране, следующее уходит как обычно', () => {
  const { close } = open();
  expect(ids()).toEqual(['home', 'form', 'form+1']);
  back();
  settle();
  expect(close).toHaveBeenCalledTimes(1);
  expect([browser.index, routed]).toEqual([1, []]);
  back();
  expect([browser.index, routed]).toEqual([0, ['home']]);
  expect(close).toHaveBeenCalledTimes(1);
});

test('окно закрыли сами: шаг снят, роутер о нём не знает, «Вперёд» никуда не ведёт', () => {
  const { close, release } = open();
  release();
  settle();
  expect([browser.index, routed]).toEqual([1, []]);
  browser.move(1);
  settle();
  expect(browser.index).toBe(1);
  expect(close).not.toHaveBeenCalled();
});

test('окно поверх панели: «Назад» закрывает их по одному сверху', () => {
  const sheet = open();
  const dialog = open();
  expect(browser.index).toBe(3);
  back();
  settle();
  expect([sheet.close, dialog.close].map((close) => close.mock.calls.length)).toEqual([0, 1]);
  expect(browser.index).toBe(2);
  back();
  settle();
  expect(sheet.close).toHaveBeenCalledTimes(1);
  expect([browser.index, routed]).toEqual([1, []]);
});

test('оба окна закрылись разом: сняты оба шага', () => {
  const sheet = open();
  const dialog = open();
  sheet.release();
  dialog.release();
  settle();
  expect([browser.index, routed]).toEqual([1, []]);
});

test('окно не закрылось, потому что ждёт ответа: шаг вернулся, «Назад» не уводит', () => {
  const { close } = open(false);
  for (const times of [1, 2]) {
    back();
    settle();
    expect(close).toHaveBeenCalledTimes(times);
    expect([browser.index, routed]).toEqual([2, []]);
  }
});

test('закрыли и сразу открыли: шаг один', () => {
  open().release();
  const { close } = open();
  settle();
  expect(ids()).toEqual(['home', 'form', 'form+1']);
  back();
  expect(close).toHaveBeenCalledTimes(1);
  settle();
  expect(browser.index).toBe(1);
});

describe('роутер меняет историю', () => {
  const { pushState, go, replaceState } = {
    pushState: (state: State) => globalThis.history.pushState(state, '', '/'),
    go: (delta: number) => globalThis.history.go(delta),
    replaceState: (state: State) => globalThis.history.replaceState(state, '', '/'),
  };

  test.each(['панель закрыли до перехода', 'панель ещё открыта'])(
    '%s: новый экран лежит прямо над прежним',
    (name) => {
      const { close, release } = open();
      if (name === 'панель закрыли до перехода') release();
      pushState({ id: 'new' });
      settle();
      expect(ids()).toEqual(['home', 'form', 'new']);
      // Экран потерял фокус, панель закрывается уже без шага.
      release();
      settle();
      back();
      expect([browser.index, routed]).toEqual([1, ['form']]);
      expect(close).not.toHaveBeenCalled();
    },
  );

  test('возврат с закрытием окна: шаг окна к нему не считается', () => {
    const { release } = open();
    release();
    go(-1);
    settle();
    expect([browser.index, routed]).toEqual([0, ['home']]);
  });

  test('замена адреса ждёт закрытия окна и достаётся самому экрану', () => {
    const { release } = open();
    replaceState({ id: 'login' });
    expect(ids()).toEqual(['home', 'form', 'form+1']);
    release();
    settle();
    expect(ids().slice(0, 2)).toEqual(['home', 'login']);
    expect(browser.index).toBe(1);
  });

  test('без окон команды выполняются сразу', () => {
    replaceState({ id: 'other' });
    pushState({ id: 'new' });
    expect(ids()).toEqual(['home', 'other', 'new']);
  });

  test('браузер не выполнил переход: команды не теряются', () => {
    const { release } = open();
    browser.stuck = true;
    release();
    pushState({ id: 'new' });
    settle();
    expect(ids().at(-1)).toBe('new');
  });
});

test('ушли сразу дальше окна: экран открывает роутер', () => {
  open();
  browser.move(-2);
  settle();
  expect([browser.index, routed]).toEqual([0, ['home']]);
});

test('страницу перезагрузили с открытыми окнами: их шаги убраны, команда роутера ждёт', () => {
  const left = [HOME, FORM, { ...FORM, window: 1 }, { ...FORM, window: 2 }];
  load(left);
  settle();
  expect(browser.index).toBe(1);

  load(left);
  globalThis.history.replaceState({ id: 'started' }, '', '/');
  settle();
  expect([browser.index, routed]).toEqual([1, []]);
  expect(browser.history.state).toEqual({ id: 'started' });
});
