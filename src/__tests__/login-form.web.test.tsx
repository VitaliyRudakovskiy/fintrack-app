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
  const names = ['document', 'visualViewport', 'requestAnimationFrame'] as const;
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

  beforeEach(() => {
    order.length = 0;
    page = new EventTarget();
    viewport = new EventTarget();
    define('document', page);
    define('visualViewport', viewport);
    define('requestAnimationFrame', (run: () => void) => {
      run();
      return 1;
    });
  });

  afterEach(() => {
    names.forEach((name, index) => {
      const original = originals[index];
      if (original) Object.defineProperty(globalThis, name, original);
      else Reflect.deleteProperty(globalThis, name);
    });
  });

  function Probe() {
    useRevealOnKeyboard(useRef(button as unknown as ComponentRef<typeof View>));
    return null;
  }

  test('при фокусе и открытии клавиатуры показывает кнопку, затем поле', async () => {
    await renderUI(<Probe />);
    page.activeElement = field;
    page.dispatchEvent(new Event('focusin'));
    expect(order).toEqual(['кнопка', 'поле']);
    viewport.dispatchEvent(new Event('resize'));
    expect(order).toEqual(['кнопка', 'поле', 'кнопка', 'поле']);
  });

  test('фокус вне полей формы ничего не прокручивает, после ухода слушателей нет', async () => {
    const { rerender } = await renderUI(<Probe />);
    for (const target of [alien, link]) {
      page.activeElement = target;
      viewport.dispatchEvent(new Event('resize'));
    }
    page.activeElement = field;
    await rerender(null);
    page.dispatchEvent(new Event('focusin'));
    viewport.dispatchEvent(new Event('resize'));
    expect(order).toEqual([]);
  });
});
