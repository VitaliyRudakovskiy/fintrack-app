import { act, createRef, type ComponentProps, type ComponentRef } from 'react';
import { useColorScheme, type TextInput } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { TextField } from '@/components/ui/TextField';
import { fieldProps } from '@/lib/fieldA11y.web';
import { byRole, byText, flatStyle, press, renderUI } from '@/test-utils/render';

const deviceScheme = jest.mocked(useColorScheme);
const onChangeText = jest.fn();

beforeEach(() => {
  onChangeText.mockClear();
});

afterEach(() => {
  deviceScheme.mockReturnValue('light');
});

const HINT = 'Сумму можно не указывать. Накопить больше тоже можно.';
const ERROR = 'Введите название';

const field = (props: Partial<ComponentProps<typeof TextField>> = {}) => (
  <TextField label="Название" value="Ноутбук" onChangeText={onChangeText} {...props} />
);

const input = (container: TestInstance) =>
  container.queryAll((node) => 'onChangeText' in node.props || 'secureTextEntry' in node.props)[0];

function look(container: TestInstance) {
  const frame = input(container).parent;
  if (!frame) throw new Error('у поля нет рамки');
  const { borderWidth, borderColor, backgroundColor, minHeight, borderRadius } = flatStyle(frame);
  return {
    borderWidth,
    borderColor,
    backgroundColor,
    minHeight,
    borderRadius,
    color: flatStyle(input(container)).color,
    // Текст стоит в 16 от внешнего края при любой толщине границы.
    textStart: borderWidth + flatStyle(input(container)).paddingLeft,
  };
}

const BASE = { minHeight: 54, borderRadius: 14, textStart: 16 };

const LOOKS = [
  ['light', '#7C8983', '#1B4D3E', '#AE3225', '#D8DFDB', '#FFFFFF', '#E7ECE9', '#14211D', '#5A6862'],
  ['dark', '#70807A', '#8CD1B2', '#F2938A', '#2D3934', '#18201D', '#25302B', '#ECF2EF', '#8D9C95'],
] as const;

test.each(LOOKS)(
  'вид состояний, схема %s',
  async (scheme, line, focus, danger, offLine, surface, offSurface, ink, offInk) => {
    deviceScheme.mockReturnValue(scheme);
    const { container, rerender } = await renderUI(field());
    const normal = { ...BASE, borderWidth: 1.5, backgroundColor: surface, color: ink };
    expect(look(container)).toEqual({ ...normal, borderColor: line });
    expect(input(container).props.placeholderTextColor).toBe(offInk);

    await rerender(field({ error: ERROR }));
    expect(look(container)).toEqual({ ...normal, borderColor: danger });
    expect(flatStyle(byText(container, ERROR)[0])).toMatchObject({ color: danger, fontSize: 14 });

    await act(async () => input(container).props.onFocus({ nativeEvent: {} }));
    expect(look(container)).toEqual({ ...normal, borderWidth: 2, borderColor: danger });

    await rerender(field());
    expect(look(container)).toEqual({ ...normal, borderWidth: 2, borderColor: focus });

    await rerender(field({ disabled: true }));
    expect(look(container)).toEqual({
      ...BASE,
      borderWidth: 1.5,
      borderColor: offLine,
      backgroundColor: offSurface,
      color: offInk,
    });

    await rerender(field());
    await act(async () => input(container).props.onBlur({ nativeEvent: {} }));
    expect(look(container)).toEqual({ ...normal, borderColor: line });
  },
);

test('текст не мельче 16: иначе Safari увеличивает страницу при фокусе', async () => {
  const { container } = await renderUI(field());
  expect(flatStyle(input(container)).fontSize).toBeGreaterThanOrEqual(16);
});

test('ошибка показывается вместо подсказки', async () => {
  const { container, rerender } = await renderUI(field({ hint: HINT }));
  expect(flatStyle(byText(container, HINT)[0])).toMatchObject({ color: '#5A6862', fontSize: 14 });
  await rerender(field({ hint: HINT, error: ERROR }));
  expect(byText(container, HINT)).toHaveLength(0);
  expect(byText(container, ERROR)).toHaveLength(1);
});

describe('озвучивание', () => {
  test('в приложении имя содержит подпись и ошибку или подсказку', async () => {
    const { container, rerender } = await renderUI(field());
    const name = () => input(container).props['aria-label'];
    expect(name()).toBe('Название');
    await rerender(field({ hint: HINT }));
    expect(name()).toBe(`Название, ${HINT}`);
    await rerender(field({ hint: HINT, error: ERROR }));
    expect(name()).toBe(`Название, ${ERROR}`);
  });

  test('ошибка объявляется при появлении', async () => {
    const { container } = await renderUI(field({ error: ERROR }));
    expect(byText(container, ERROR)[0].parent?.props['aria-live']).toBe('polite');
  });

  test('в вебе описание связано с полем по id', () => {
    const props = { label: 'Название', messageId: 'm' };
    expect(fieldProps(props)).toEqual({ 'aria-label': 'Название' });
    expect(fieldProps({ ...props, hint: HINT })).toEqual({
      'aria-label': 'Название',
      'aria-describedby': 'm',
    });
    expect(fieldProps({ ...props, hint: HINT, error: ERROR })).toEqual({
      'aria-label': 'Название',
      'aria-describedby': 'm',
      'aria-invalid': true,
    });
  });
});

test('глаз показывает и скрывает пароль, не трогая значение', async () => {
  const { container } = await renderUI(field({ label: 'Пароль', value: 'secret', secure: true }));
  const eye = () => byRole(container, 'button')[0];
  expect(input(container).props).toMatchObject({
    secureTextEntry: true,
    autoCapitalize: 'none',
    autoCorrect: false,
  });
  expect(eye().props.accessibilityLabel).toBe('Показать пароль');
  expect(flatStyle(eye())).toMatchObject({ minWidth: 44, minHeight: 44 });

  await press(eye());
  expect(input(container).props.secureTextEntry).toBe(false);
  expect(eye().props.accessibilityLabel).toBe('Скрыть пароль');
  expect(
    container.queryAll((node) => node.props.testID === 'phosphor-react-native-eye-slash-regular'),
  ).toHaveLength(1);

  await press(eye());
  expect(input(container).props.secureTextEntry).toBe(true);
  expect(onChangeText).not.toHaveBeenCalled();
});

test('без secure глаза нет', async () => {
  const { container } = await renderUI(field());
  expect(byRole(container, 'button')).toHaveLength(0);
  expect(input(container).props.secureTextEntry).toBe(false);
});

test.each(['username', 'email'] as const)('%s вводится без заглавных', async (autoComplete) => {
  const { container } = await renderUI(field({ autoComplete }));
  expect(input(container).props).toMatchObject({ autoCapitalize: 'none', autoCorrect: false });
});

test('неактивное поле не редактируется, глаз не нажимается', async () => {
  const { container } = await renderUI(field({ secure: true, disabled: true }));
  expect(input(container).props.editable).toBe(false);
  await press(byRole(container, 'button')[0]);
  expect(input(container).props.secureTextEntry).toBe(true);
});

test('свойства ввода и ref доходят до поля', async () => {
  const ref = createRef<ComponentRef<typeof TextInput>>();
  const onSubmitEditing = jest.fn();
  const { container } = await renderUI(
    field({
      ref,
      onSubmitEditing,
      maxLength: 50,
      placeholder: 'Например, отпуск',
      keyboardType: 'decimal-pad',
      returnKeyType: 'next',
    }),
  );
  expect(ref.current).not.toBeNull();
  expect(input(container).props).toMatchObject({
    maxLength: 50,
    placeholder: 'Например, отпуск',
    keyboardType: 'decimal-pad',
    returnKeyType: 'next',
    onSubmitEditing,
  });
});
