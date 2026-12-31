import { act, type ComponentProps } from 'react';
import type { TestInstance } from 'test-renderer';

import { ListRow } from '@/components/ui/ListRow';
import { byRole, byText, flatStyle, press, pressIn, pressOut, renderUI } from '@/test-utils/render';

const onPress = jest.fn();

beforeEach(() => {
  onPress.mockClear();
});

const row = (props: Partial<ComponentProps<typeof ListRow>> = {}) => (
  <ListRow title="Тема" icon="moon" {...props} />
);

const root = (container: TestInstance) => container.children[0] as TestInstance;
const glyph = (container: TestInstance, name: string) =>
  container.queryAll((node) => node.props.testID === `phosphor-react-native-${name}`)[0]?.props;

test('высота 56, с подписью 60, без боковых полей', async () => {
  const { container, rerender } = await renderUI(row());
  const style = flatStyle(root(container));
  expect(style).toMatchObject({ minHeight: 56, gap: 12, flexDirection: 'row' });
  expect(style).not.toHaveProperty('paddingHorizontal');
  await rerender(row({ subtitle: 'Подпись' }));
  expect(flatStyle(root(container)).minHeight).toBe(60);
});

test('тексты из макета, длинное название не вытесняет значение', async () => {
  const { container } = await renderUI(row({ subtitle: 'Подпись', value: 'Как в системе' }));
  const [title] = byText(container, 'Тема');
  expect(flatStyle(title)).toMatchObject({ fontSize: 16, color: '#14211D' });
  expect(title.props.numberOfLines).toBe(2);
  expect(title.parent && flatStyle(title.parent)).toMatchObject({ flex: 1, minWidth: 0 });
  expect(flatStyle(byText(container, 'Подпись')[0])).toMatchObject({
    fontSize: 14,
    color: '#5A6862',
  });
  const [value] = byText(container, 'Как в системе');
  expect(flatStyle(value)).toMatchObject({ fontSize: 15, color: '#5A6862' });
  expect(value.props.numberOfLines).toBe(1);
  expect(value.parent && flatStyle(value.parent)).toMatchObject({ flexShrink: 0, maxWidth: '50%' });
});

test('без onPress это не кнопка и шеврона нет', async () => {
  const { container } = await renderUI(row({ trailing: 'chevron' }));
  expect(byRole(container, 'button')).toHaveLength(0);
  expect(container.queryAll((node) => 'onClick' in node.props)).toHaveLength(0);
  expect(glyph(container, 'caret-right-regular')).toBeUndefined();
});

test('нажимаемая: один элемент с полной подписью, шеврон, onPress', async () => {
  const { container } = await renderUI(
    row({ subtitle: 'Подпись', value: '11', trailing: 'chevron', onPress }),
  );
  const [button] = byRole(container, 'button');
  expect(button.props.accessibilityLabel).toBe('Тема, Подпись, 11');
  expect(button.props.accessibilityState?.selected).toBeUndefined();
  expect(glyph(container, 'caret-right-regular')).toMatchObject({ width: 18, color: '#5A6862' });
  await press(button);
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('нажатая бледнеет', async () => {
  jest.useFakeTimers();
  try {
    const { container } = await renderUI(row({ onPress }));
    const [button] = byRole(container, 'button');
    expect(flatStyle(button).opacity).toBeUndefined();
    await pressIn(button);
    expect(flatStyle(button).opacity).toBe(0.7);
    await pressOut(button);
    await act(async () => jest.advanceTimersByTime(500));
    expect(flatStyle(button).opacity).toBeUndefined();
  } finally {
    jest.useRealTimers();
  }
});

test('выбранная: галочка, залитый значок и признак выбора', async () => {
  const { container, rerender } = await renderUI(row({ trailing: 'check', onPress }));
  expect(glyph(container, 'check-regular')).toMatchObject({ width: 22, color: '#1B4D3E' });
  expect(glyph(container, 'moon-fill')).toMatchObject({ width: 24, color: '#4F5E58' });
  expect(byRole(container, 'button')[0].props.accessibilityState).toMatchObject({ selected: true });

  await rerender(row({ trailing: 'check' }));
  expect(glyph(container, 'check-regular')).toBeDefined();
  expect(root(container).props['aria-selected']).toBe(true);
});

test('danger красит значок и название, iconColor не учитывается', async () => {
  const { container } = await renderUI(row({ tone: 'danger', iconColor: 'cat-food' }));
  expect(glyph(container, 'moon-regular').color).toBe('#AE3225');
  expect(flatStyle(byText(container, 'Тема')[0]).color).toBe('#AE3225');
});

test('значок: нет без icon, замена при null, цвет hex', async () => {
  const { container, rerender } = await renderUI(row({ icon: undefined }));
  expect(container.queryAll((node) => node.props.testID !== undefined)).toHaveLength(0);
  await rerender(row({ icon: null, iconColor: '#26704A' }));
  expect(glyph(container, 'dots-three-outline-regular').color).toBe('#26704A');
});

test('выбранная без нажатия озвучивается одной подписью с признаком выбора', async () => {
  const { container, rerender } = await renderUI(
    row({ subtitle: 'Подпись', value: '11', trailing: 'check' }),
  );
  expect(root(container).props).toMatchObject({
    accessible: true,
    'aria-label': 'Тема, Подпись, 11',
    'aria-selected': true,
  });
  await rerender(row({ trailing: 'none' }));
  expect(root(container).props.accessible).toBeUndefined();
  expect(root(container).props['aria-selected']).toBeUndefined();
});
