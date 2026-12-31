import { useIsFocused } from 'expo-router';
import { act } from 'react';

import { useKeypadKeyboard } from '@/components/ui/useKeypadKeyboard.web';
import { renderUI } from '@/test-utils/render';

jest.mock('expo-router', () => ({ useIsFocused: jest.fn(() => true) }));

const focused = jest.mocked(useIsFocused);
const onKey = jest.fn();
let listeners: ((event: object) => void)[] = [];

const originals = {
  add: globalThis.addEventListener,
  remove: globalThis.removeEventListener,
};

beforeEach(() => {
  onKey.mockClear();
  listeners = [];
  Object.assign(globalThis, {
    addEventListener: (_type: string, listener: (event: object) => void) =>
      listeners.push(listener),
    removeEventListener: (_type: string, listener: (event: object) => void) => {
      listeners = listeners.filter((item) => item !== listener);
    },
  });
});

afterEach(() => {
  focused.mockReturnValue(true);
  Object.assign(globalThis, {
    addEventListener: originals.add,
    removeEventListener: originals.remove,
  });
});

function Probe({ disabled = false }: { disabled?: boolean }) {
  useKeypadKeyboard(onKey, disabled);
  return null;
}

const type = (key: string, extra: object = {}) =>
  act(async () =>
    listeners.forEach((listener) => listener({ key, target: { tagName: 'BODY' }, ...extra })),
  );

test('цифры, запятая, точка и Backspace доходят до клавиатуры сумм', async () => {
  await renderUI(<Probe />);
  for (const key of ['0', '9', ',', '.', 'Backspace']) await type(key);
  expect(onKey.mock.calls).toEqual([['0'], ['9'], [','], [','], ['backspace']]);
});

test('остальные клавиши, сочетания и чужие поля не учитываются', async () => {
  await renderUI(<Probe />);
  for (const key of ['a', 'Enter', ' ', 'F5', '-', 'Delete', '']) await type(key);
  await type('1', { ctrlKey: true });
  await type('1', { metaKey: true });
  await type('1', { altKey: true });
  await type('1', { isComposing: true });
  await type('1', { target: { tagName: 'INPUT' } });
  await type('1', { target: { tagName: 'TEXTAREA' } });
  await type('1', { target: { tagName: 'DIV', isContentEditable: true } });
  expect(onKey).not.toHaveBeenCalled();
});

test('неактивная клавиатура и экран не в фокусе не слушают', async () => {
  const { rerender } = await renderUI(<Probe disabled />);
  expect(listeners).toHaveLength(0);
  await rerender(<Probe />);
  expect(listeners).toHaveLength(1);
  focused.mockReturnValue(false);
  await rerender(<Probe key="other" />);
  expect(listeners).toHaveLength(0);
});

test('слушатель снимается при размонтировании', async () => {
  const { rerender } = await renderUI(<Probe />);
  expect(listeners).toHaveLength(1);
  await rerender(null);
  expect(listeners).toHaveLength(0);
});
