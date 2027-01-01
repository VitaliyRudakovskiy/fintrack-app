import { act } from 'react';
import { Keyboard } from 'react-native';
import { createRoot } from 'test-renderer';

import { useBlurOnKeyboardHide } from '@/components/operation/useBlurOnKeyboardHide';
import { useBlurOnKeyboardHide as useBlurOnKeyboardHideWeb } from '@/components/operation/useBlurOnKeyboardHide.web';

type Hook = (focused: boolean) => void;

async function run(useHook: Hook, focused: boolean) {
  function Probe({ active }: { active: boolean }) {
    useHook(active);
    return null;
  }
  const root = createRoot();
  const render = (active: boolean) => act(async () => root.render(<Probe active={active} />));
  await render(focused);
  return { render, unmount: () => act(async () => root.unmount()) };
}

test('натив: клавиатура закрылась, фокус снят; без фокуса не слушает', async () => {
  const remove = jest.fn();
  const listen = jest.spyOn(Keyboard, 'addListener').mockReturnValue({ remove } as never);
  const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
  const view = await run(useBlurOnKeyboardHide, false);
  expect(listen).not.toHaveBeenCalled();
  await view.render(true);
  expect(listen.mock.calls[0][0]).toBe('keyboardDidHide');
  (listen.mock.calls[0][1] as () => void)();
  expect(dismiss).toHaveBeenCalledTimes(1);
  await view.unmount();
  expect(remove).toHaveBeenCalledTimes(1);
});

describe('веб', () => {
  const blur = jest.fn();
  const listeners = new Set<() => void>();
  const viewport = {
    height: 800,
    scale: 1,
    offsetTop: 0,
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  };
  const scope = globalThis as Record<string, unknown>;
  const before = { window: scope.window, document: scope.document };

  beforeEach(() => {
    blur.mockClear();
    listeners.clear();
    viewport.height = 800;
    scope.window = { innerHeight: 800, visualViewport: viewport };
    scope.document = { activeElement: { blur } };
  });
  afterEach(() => Object.assign(scope, before));

  const resize = (height: number) => {
    viewport.height = height;
    for (const listener of [...listeners]) listener();
  };

  test('фокус снят, когда клавиатура закрылась, и только тогда', async () => {
    const view = await run(useBlurOnKeyboardHideWeb, true);
    // Панель адреса браузера.
    resize(740);
    resize(800);
    expect(blur).not.toHaveBeenCalled();
    resize(500);
    // Подсказки над клавиатурой.
    resize(540);
    expect(blur).not.toHaveBeenCalled();
    resize(800);
    expect(blur).toHaveBeenCalledTimes(1);
    await view.unmount();
    expect(listeners.size).toBe(0);
  });

  test('поле не в фокусе: не слушает', async () => {
    const view = await run(useBlurOnKeyboardHideWeb, false);
    expect(listeners.size).toBe(0);
    await view.unmount();
  });
});
