import { useRef, type ComponentRef } from 'react';
import { Text, View } from 'react-native';

import { FormContainer } from '@/components/auth/FormContainer.web';
import { useRevealOnKeyboard } from '@/components/auth/useRevealOnKeyboard.web';
import { byText, renderUI } from '@/test-utils/render';

test('поля лежат в form, её отправка страницу не перезагружает', async () => {
  const { container } = await renderUI(
    <FormContainer>
      <Text>Поле</Text>
    </FormContainer>,
  );
  const [form] = container.queryAll((node) => node.type === 'form');
  expect(byText(form, 'Поле')).toHaveLength(1);
  const event = { preventDefault: jest.fn() };
  form.props.onSubmit(event);
  expect(event.preventDefault).toHaveBeenCalledTimes(1);
});

describe('useRevealOnKeyboard', () => {
  const names = [
    'document',
    'visualViewport',
    'requestAnimationFrame',
    'cancelAnimationFrame',
  ] as const;
  const originals = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name));
  const define = (name: string, value: unknown) =>
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });

  const order: string[] = [];
  const element = (name: string, isField: boolean) => ({
    matches: () => isField,
    scrollIntoView: jest.fn((options: object) => {
      expect(options).toEqual({ block: 'nearest' });
      order.push(name);
    }),
  });
  const field = element('поле', true);
  const alien = element('чужое поле', true);
  const link = element('не поле', false);
  const button = {
    ...element('кнопка', false),
    closest: () => ({ contains: (node: object) => node !== alien }),
  };
  let page: EventTarget & { activeElement?: object };
  let viewport: EventTarget;
  let frames: Map<number, () => void>;
  const runFrames = () => {
    const waiting = [...frames.values()];
    frames.clear();
    for (const run of waiting) run();
  };

  beforeEach(() => {
    order.length = 0;
    page = new EventTarget();
    viewport = new EventTarget();
    define('document', page);
    define('visualViewport', viewport);
    frames = new Map();
    let last = 0;
    define('requestAnimationFrame', (run: () => void) => {
      last += 1;
      frames.set(last, run);
      return last;
    });
    define('cancelAnimationFrame', (id: number) => frames.delete(id));
  });

  afterEach(() => {
    names.forEach((name, index) => {
      const original = originals[index];
      if (original) Object.defineProperty(globalThis, name, original);
      else Reflect.deleteProperty(globalThis, name);
    });
  });

  function Probe({ error = null }: { error?: object | null }) {
    useRevealOnKeyboard(useRef(button as unknown as ComponentRef<typeof View>), error);
    return null;
  }

  test('при фокусе и открытии клавиатуры показывает кнопку, затем поле', async () => {
    await renderUI(<Probe />);
    page.activeElement = field;
    page.dispatchEvent(new Event('focusin'));
    runFrames();
    expect(order).toEqual(['кнопка', 'поле']);
    viewport.dispatchEvent(new Event('resize'));
    runFrames();
    expect(order).toEqual(['кнопка', 'поле', 'кнопка', 'поле']);
  });

  test('фокус вне полей формы ничего не прокручивает, после ухода слушателей нет', async () => {
    const { rerender } = await renderUI(<Probe />);
    for (const target of [alien, link]) {
      page.activeElement = target;
      viewport.dispatchEvent(new Event('resize'));
      runFrames();
    }
    page.activeElement = field;
    await rerender(null);
    page.dispatchEvent(new Event('focusin'));
    viewport.dispatchEvent(new Event('resize'));
    runFrames();
    expect(order).toEqual([]);
  });

  test('новая ошибка видна и тогда, когда фокуса в поле нет', async () => {
    const { rerender } = await renderUI(<Probe />);
    const error = {};
    await rerender(<Probe error={error} />);
    await rerender(<Probe error={error} />);
    expect(order).toEqual(['кнопка']);
    await rerender(<Probe error={{}} />);
    expect(order).toEqual(['кнопка', 'кнопка']);
    await rerender(<Probe />);
    expect(order).toHaveLength(2);
  });

  test('экран закрыт до следующего кадра: прокрутки нет', async () => {
    const { rerender } = await renderUI(<Probe />);
    page.activeElement = field;
    page.dispatchEvent(new Event('focusin'));
    expect(frames.size).toBe(1);
    await rerender(null);
    runFrames();
    expect(order).toEqual([]);
  });
});
