import { act, type ComponentProps } from 'react';
import { ScrollView } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { byRole, byText, flatStyle, press, renderUI } from '@/test-utils/render';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 16, left: 0 }),
}));

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(() => ({ width: 360, height: 640, scale: 2, fontScale: 1 })),
}));

// Заглушка ScrollView держит методы в прототипе.
const { scrollToEnd } = (ScrollView as unknown as { prototype: { scrollToEnd: jest.Mock } })
  .prototype;

const onConfirm = jest.fn<void | Promise<unknown>, []>();
const onCancel = jest.fn();

beforeEach(() => {
  scrollToEnd.mockClear();
  onConfirm.mockReset();
  onCancel.mockClear();
});

const MESSAGE = 'В отчёт сумма не попадёт.\n\nОткрыть цель снова нельзя.';

const dialog = (props: Partial<ComponentProps<typeof ConfirmDialog>> = {}) => (
  <ConfirmDialog
    visible
    title="Закрыть цель «Ноутбук»?"
    message={MESSAGE}
    confirmLabel="Закрыть цель"
    confirmVariant="danger"
    cancelLabel="Оставить открытой"
    onConfirm={onConfirm}
    onCancel={onCancel}
    {...props}
  />
);

const confirmButton = (container: TestInstance) => byRole(container, 'button')[0];
const cancelButton = (container: TestInstance) => byRole(container, 'button')[1];
const modal = (container: TestInstance) =>
  container.queryAll((node) => 'onRequestClose' in node.props)[0];
const back = (container: TestInstance) => act(async () => modal(container).props.onRequestClose());

test('закрытое ничего не рисует', async () => {
  const { container } = await renderUI(dialog({ visible: false }));
  expect(container.children).toHaveLength(0);
});

test('имя, оба абзаца и порядок кнопок', async () => {
  const { container } = await renderUI(dialog());
  expect(modal(container).props['aria-label']).toBe('Закрыть цель «Ноутбук»?');
  expect(byText(container, MESSAGE)).toHaveLength(1);
  expect(byRole(container, 'button').map((node) => node.props.accessibilityLabel)).toEqual([
    'Закрыть цель',
    'Оставить открытой',
  ]);
});

test('размеры из макета, высота не больше экрана без вырезов и полей', async () => {
  const { container } = await renderUI(dialog());
  const [window] = container.queryAll((node) => node.props.testID === 'dialog-window');
  expect(flatStyle(window)).toMatchObject({
    maxWidth: 350,
    padding: 20,
    borderRadius: 28,
    gap: 10,
    maxHeight: 560,
    backgroundColor: '#FFFFFF',
  });
  const [scroll] = container.queryAll((node) => node.type === 'RCTScrollView');
  expect(byText(scroll, MESSAGE)).toHaveLength(1);
  expect(byRole(scroll, 'button')).toHaveLength(0);
});

test.each([
  ['danger', '#F8E1DD'],
  ['primary', '#1B4D3E'],
] as const)('%s: цвет подтверждения, отмена всегда soft', async (confirmVariant, background) => {
  const { container } = await renderUI(dialog({ confirmVariant }));
  expect(flatStyle(confirmButton(container)).backgroundColor).toBe(background);
  expect(flatStyle(cancelButton(container)).backgroundColor).toBe('#D6E6DE');
});

describe('отмена', () => {
  test('кнопка, Escape и «Назад»', async () => {
    const { container } = await renderUI(dialog());
    await press(cancelButton(container));
    await back(container);
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  test('при loading не срабатывает', async () => {
    const { container } = await renderUI(dialog({ loading: true }));
    await press(cancelButton(container));
    await back(container);
    expect(onCancel).not.toHaveBeenCalled();
    expect(confirmButton(container).props.accessibilityState).toMatchObject({ busy: true });
    // Настоящий disabled в вебе вытолкнул бы фокус из окна.
    expect(cancelButton(container).props.accessibilityState).toMatchObject({ disabled: true });
    expect(cancelButton(container).props.onStartShouldSetResponder()).toBe(true);
  });
});

describe('вторая кнопка делает другое действие', () => {
  const onDismiss = jest.fn();
  const scrim = (container: TestInstance) =>
    container.queryAll((node) => node.props.testID === 'dialog-scrim')[0];
  beforeEach(() => onDismiss.mockClear());

  test('Escape, «Назад» и фон закрывают окно, кнопки их не вызывают', async () => {
    const { container } = await renderUI(dialog({ onDismiss }));
    await back(container);
    await act(async () => scrim(container).props.onResponderRelease());
    expect(onDismiss).toHaveBeenCalledTimes(2);
    expect(onCancel).not.toHaveBeenCalled();
    await press(cancelButton(container));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(2);
  });

  test('при loading окно не закрыть', async () => {
    const { container } = await renderUI(dialog({ onDismiss, loading: true }));
    await back(container);
    await act(async () => scrim(container).props.onResponderRelease());
    expect(onDismiss).not.toHaveBeenCalled();
  });

  test('без onDismiss нажатие на фон ничего не делает', async () => {
    const { container } = await renderUI(dialog());
    expect(scrim(container)).toBeUndefined();
  });
});

describe('повторное нажатие', () => {
  const pressTwice = (container: TestInstance) =>
    act(async () => {
      const { onClick } = confirmButton(container).props;
      onClick({ nativeEvent: {} });
      onClick({ nativeEvent: {} });
    });

  test('два подряд дают один onConfirm, и до перерисовки, и после', async () => {
    const { container, rerender } = await renderUI(dialog());
    await pressTwice(container);
    await rerender(dialog());
    await press(confirmButton(container));
    await rerender(dialog({ loading: true }));
    await press(confirmButton(container));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  test('после loading снова можно', async () => {
    const { container, rerender } = await renderUI(dialog());
    await press(confirmButton(container));
    await rerender(dialog({ loading: true }));
    await rerender(dialog({ error: 'Не удалось' }));
    await press(confirmButton(container));
    expect(onConfirm).toHaveBeenCalledTimes(2);
  });

  test('ошибка без loading снимает блокировку, а её очистка нет', async () => {
    const { container, rerender } = await renderUI(dialog());
    await press(confirmButton(container));
    await rerender(dialog({ error: 'Не удалось' }));
    await press(confirmButton(container));
    expect(onConfirm).toHaveBeenCalledTimes(2);
    await rerender(dialog({ error: null }));
    await press(confirmButton(container));
    expect(onConfirm).toHaveBeenCalledTimes(2);
  });

  test.each(['resolve', 'reject'] as const)('после промиса (%s) снова можно', async (outcome) => {
    let settle = () => {};
    onConfirm.mockImplementationOnce(
      () =>
        new Promise((resolve, reject) => {
          settle = () => (outcome === 'resolve' ? resolve(null) : reject(new Error('нет сети')));
        }),
    );
    const { container } = await renderUI(dialog());
    await pressTwice(container);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await act(async () => settle());
    await press(confirmButton(container));
    expect(onConfirm).toHaveBeenCalledTimes(2);
  });

  test('итог прежнего промиса не снимает блокировку с нового', async () => {
    const settles: (() => void)[] = [];
    onConfirm.mockImplementation(() => new Promise<void>((resolve) => settles.push(resolve)));
    const { container, rerender } = await renderUI(dialog());
    await press(confirmButton(container));
    await rerender(dialog({ error: 'Не удалось' }));
    await press(confirmButton(container));
    expect(onConfirm).toHaveBeenCalledTimes(2);

    await act(async () => settles[0]());
    await press(confirmButton(container));
    expect(onConfirm).toHaveBeenCalledTimes(2);
    await act(async () => settles[1]());
    await press(confirmButton(container));
    expect(onConfirm).toHaveBeenCalledTimes(3);
  });

  test('исключение в onConfirm не блокирует окно навсегда', async () => {
    onConfirm.mockImplementationOnce(() => {
      throw new Error('сбой');
    });
    const { container } = await renderUI(dialog());
    await expect(press(confirmButton(container))).rejects.toThrow('сбой');
    await press(confirmButton(container));
    expect(onConfirm).toHaveBeenCalledTimes(2);
  });

  test('новое открытие начинается без блокировки', async () => {
    const { container, rerender } = await renderUI(dialog());
    await press(confirmButton(container));
    await rerender(dialog({ visible: false }));
    await rerender(dialog());
    await press(confirmButton(container));
    expect(onConfirm).toHaveBeenCalledTimes(2);
  });
});

test('у длинного текста окно прокручивается к ошибке', async () => {
  const { container, rerender } = await renderUI(dialog());
  const scroll = () => container.queryAll((node) => node.type === 'RCTScrollView')[0];
  const resize = () => act(async () => scroll().props.onContentSizeChange(310, 900));
  await resize();
  expect(scrollToEnd).not.toHaveBeenCalled();
  await rerender(dialog({ error: 'Не удалось закрыть' }));
  await resize();
  expect(scrollToEnd).toHaveBeenCalledWith({ animated: false });
});

test('ошибка видна внутри окна, обе кнопки активны', async () => {
  const { container, rerender } = await renderUI(dialog());
  expect(byRole(container, 'alert')).toHaveLength(0);
  await rerender(dialog({ error: 'Не удалось закрыть' }));
  const [alert] = byRole(container, 'alert');
  expect(flatStyle(byText(alert, 'Не удалось закрыть')[0])).toMatchObject({
    color: '#AE3225',
    fontSize: 14,
  });
  await press(confirmButton(container));
  await press(cancelButton(container));
  expect(onConfirm).toHaveBeenCalledTimes(1);
  expect(onCancel).toHaveBeenCalledTimes(1);
});

test('первым фокус получает заголовок, а не кнопка подтверждения', async () => {
  const { container } = await renderUI(dialog());
  const [title] = container.queryAll((node) => node.props.testID === 'dialog-title');
  expect(byText(title, 'Закрыть цель «Ноутбук»?')).toHaveLength(1);
  expect(title.props.tabIndex).toBe(-1);
});
