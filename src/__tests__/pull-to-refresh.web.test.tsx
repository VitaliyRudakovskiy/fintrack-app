import { useRef } from 'react';

import { usePullToRefresh } from '@/components/ui/usePullToRefresh';
import { renderUI } from '@/test-utils/render';

const onRefresh = jest.fn();
const onMove = jest.fn();
const onEnd = jest.fn();

const WIDTH = 300;

/** Прокрутка без DOM: слушатели настоящие, остальное заменено. */
function createNode() {
  return Object.assign(new EventTarget(), {
    scrollTop: 0,
    clientWidth: WIDTH,
    style: { userSelect: '' },
    /** Нажатие пришлось на поле ввода. */
    field: null as object | null,
    getBoundingClientRect: () => ({ left: 0 }),
    closest: () => node.field,
  });
}

let node: ReturnType<typeof createNode>;
let page: EventTarget;

const originals = {
  addEventListener: globalThis.addEventListener,
  removeEventListener: globalThis.removeEventListener,
  getSelection: globalThis.getSelection,
};

beforeEach(() => {
  jest.clearAllMocks();
  node = createNode();
  page = new EventTarget();
  Object.assign(globalThis, {
    addEventListener: page.addEventListener.bind(page),
    removeEventListener: page.removeEventListener.bind(page),
    getSelection: () => null,
  });
});

afterEach(() => {
  Object.assign(globalThis, originals);
});

function Probe({ refreshing = false, enabled = true }) {
  const ref = useRef(node as unknown as HTMLElement);
  usePullToRefresh(ref, {
    refreshing,
    onRefresh: enabled ? onRefresh : undefined,
    onMove,
    onEnd,
  });
  return null;
}

function send(target: EventTarget, type: string, props: object) {
  const event = Object.assign(new Event(type, { cancelable: true }), props);
  target.dispatchEvent(event);
  return event;
}

const touch = (type: string, ...points: [x: number, y: number][]) =>
  send(node, type, { touches: points.map(([clientX, clientY]) => ({ clientX, clientY })) });

const mouse = (target: EventTarget, type: string, clientY: number, props: object = {}) =>
  send(target, type, { clientX: 50, clientY, button: 0, detail: 1, ...props });

/** Протяжка пальцем от y = 100. */
function pull(distance: number, last = 'touchend') {
  touch('touchstart', [50, 100]);
  touch('touchmove', [50, 100 + distance / 2]);
  touch('touchmove', [50, 100 + distance]);
  touch(last);
}

test.each([
  [64, 1],
  [63, 0],
  [200, 1],
])('протяжка на %i: обновлений %i', async (distance, calls) => {
  await renderUI(<Probe />);
  pull(distance);
  expect(onRefresh).toHaveBeenCalledTimes(calls);
  expect(onMove).toHaveBeenLastCalledWith(distance);
  expect(onEnd).toHaveBeenCalledTimes(1);
});

test('жест забирает движение у браузера', async () => {
  await renderUI(<Probe />);
  touch('touchstart', [50, 100]);
  expect(touch('touchmove', [50, 110]).defaultPrevented).toBe(true);
});

test('из середины списка, вбок и вверх жеста нет', async () => {
  await renderUI(<Probe />);
  node.scrollTop = 10;
  pull(200);
  node.scrollTop = 0;
  for (const [x, y] of [
    [100, 110],
    [50, 60],
  ]) {
    touch('touchstart', [50, 100]);
    expect(touch('touchmove', [x, y]).defaultPrevented).toBe(false);
    // Направление выбрано, дальше жест уже не начинается.
    expect(touch('touchmove', [50, 300]).defaultPrevented).toBe(false);
    touch('touchend');
  }
  expect(onRefresh).not.toHaveBeenCalled();
  expect(onMove).not.toHaveBeenCalled();
});

test('палец вернулся назад, жест прерван или добавился второй палец: обновления нет', async () => {
  await renderUI(<Probe />);
  touch('touchstart', [50, 100]);
  touch('touchmove', [50, 200]);
  touch('touchmove', [50, 120]);
  touch('touchend');
  pull(200, 'touchcancel');
  touch('touchstart', [50, 100]);
  touch('touchmove', [50, 200]);
  touch('touchstart', [50, 200], [80, 200]);
  touch('touchend');
  expect(onEnd).toHaveBeenCalledTimes(3);
  expect(onRefresh).not.toHaveBeenCalled();
});

test('во время обновления и без onRefresh жеста нет', async () => {
  const { rerender } = await renderUI(<Probe refreshing />);
  pull(200);
  await rerender(<Probe enabled={false} />);
  pull(200);
  expect(onMove).not.toHaveBeenCalled();
  await rerender(<Probe />);
  pull(200);
  expect(onRefresh).toHaveBeenCalledTimes(1);
});

test('протяжка мышью обновляет и не заканчивается нажатием', async () => {
  await renderUI(<Probe />);
  mouse(node, 'mousedown', 100);
  mouse(page, 'mousemove', 103);
  expect(onMove).not.toHaveBeenCalled();
  mouse(page, 'mousemove', 180);
  expect(node.style.userSelect).toBe('none');
  mouse(page, 'mouseup', 180);
  expect(onRefresh).toHaveBeenCalledTimes(1);
  expect(node.style.userSelect).toBe('');
  expect(mouse(node, 'click', 180).defaultPrevented).toBe(true);

  mouse(node, 'mousedown', 100);
  mouse(page, 'mouseup', 100);
  expect(mouse(node, 'click', 100).defaultPrevented).toBe(false);
});

test('поле ввода, полоса прокрутки и правая кнопка мыши жест не начинают', async () => {
  await renderUI(<Probe />);
  const drag = (props?: object) => {
    mouse(node, 'mousedown', 100, props);
    mouse(page, 'mousemove', 200);
    mouse(page, 'mouseup', 200);
  };
  node.field = {};
  drag();
  node.field = null;
  drag({ clientX: WIDTH + 10 });
  drag({ button: 2 });
  expect(onMove).not.toHaveBeenCalled();
  drag();
  expect(onRefresh).toHaveBeenCalledTimes(1);
});

test('после размонтирования слушателей нет', async () => {
  const { rerender } = await renderUI(<Probe />);
  mouse(node, 'mousedown', 100);
  await rerender(null);
  mouse(page, 'mousemove', 200);
  pull(200);
  expect(onMove).not.toHaveBeenCalled();
});
