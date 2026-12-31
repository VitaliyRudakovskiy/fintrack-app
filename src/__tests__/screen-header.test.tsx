import { Text } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { goBackOrHome } from '@/lib/navigation';
import { byRole, byText, flatStyle, press, renderUI } from '@/test-utils/render';

jest.mock('@/lib/navigation', () => ({ goBackOrHome: jest.fn() }));

const goBack = jest.mocked(goBackOrHome);
const onPress = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
});

const label = (node: TestInstance) => node.props.accessibilityLabel ?? node.props['aria-label'];
const buttons = (container: TestInstance) => byRole(container, 'button').map(label);
const glyph = (container: TestInstance, name: string) =>
  container.queryAll((node) => node.props.testID === `phosphor-react-native-${name}-regular`)[0];

test('по умолчанию стрелка «Назад» и заголовок в одну строку', async () => {
  const { container } = await renderUI(<ScreenHeader title="Категории" />);
  expect(buttons(container)).toEqual(['Назад']);
  expect(glyph(container, 'caret-left').props).toMatchObject({ width: 24, color: '#14211D' });
  const [title] = byText(container, 'Категории');
  expect(title.props.numberOfLines).toBe(1);
  expect(byRole(container, 'header')).toHaveLength(1);
  await press(byRole(container, 'button')[0]);
  expect(goBack).toHaveBeenCalledTimes(1);
});

test('крестик: onLeftPress вместо навигации', async () => {
  const { container } = await renderUI(
    <ScreenHeader left="close" title="Новая категория" onLeftPress={onPress} />,
  );
  expect(buttons(container)).toEqual(['Закрыть']);
  expect(glyph(container, 'x')).toBeDefined();
  await press(byRole(container, 'button')[0]);
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(goBack).not.toHaveBeenCalled();
});

test('leftDisabled не даёт закрыть', async () => {
  const { container } = await renderUI(<ScreenHeader left="close" leftDisabled />);
  await press(byRole(container, 'button')[0]);
  expect(goBack).not.toHaveBeenCalled();
});

test('действие справа', async () => {
  const { container } = await renderUI(
    <ScreenHeader left="none" rightIcon="plus" rightLabel="Добавить" onRightPress={onPress} />,
  );
  expect(buttons(container)).toEqual(['Добавить']);
  await press(byRole(container, 'button')[0]);
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('места под кнопки остаются и без кнопок', async () => {
  const { container } = await renderUI(<ScreenHeader left="none" title="Отчёт" />);
  const slots = container.queryAll((node) => flatStyle(node)?.width === 44);
  expect(slots).toHaveLength(2);
});

test('color красит заголовок, значки и крупное название', async () => {
  const { container } = await renderUI(
    <ScreenHeader
      title="Цель"
      largeTitle="Велопоход"
      color="on-goal"
      rightIcon="plus"
      rightLabel="Добавить"
      onRightPress={onPress}
    />,
  );
  const color = '#11293E';
  expect(flatStyle(byText(container, 'Цель')[0]).color).toBe(color);
  expect(flatStyle(byText(container, 'Велопоход')[0])).toMatchObject({ color, fontSize: 30 });
  expect(byText(container, 'Велопоход')[0].props.numberOfLines).toBeUndefined();
  expect(glyph(container, 'caret-left').props.color).toBe(color);
  expect(glyph(container, 'plus').props.color).toBe(color);
});

test('children вместо заголовка', async () => {
  const { container } = await renderUI(
    <ScreenHeader>
      <Text>Переключатель</Text>
    </ScreenHeader>,
  );
  expect(byText(container, 'Переключатель')).toHaveLength(1);
  expect(byRole(container, 'header')).toHaveLength(0);
});
