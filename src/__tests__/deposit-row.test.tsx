import type { ComponentProps } from 'react';
import type { TestInstance } from 'test-renderer';

import { DepositRow } from '@/components/ui/DepositRow';
import { byRole, byText, flatStyle, press, renderUI } from '@/test-utils/render';

const row = (props: Partial<ComponentProps<typeof DepositRow>> = {}) => (
  <DepositRow
    authorName="Анна"
    authorColor="#8A3B5C"
    isMe
    dateLabel="28 декабря"
    amountCents={10000}
    {...props}
  />
);

const root = (container: TestInstance) => container.children[0] as TestInstance;
const carets = (container: TestInstance) =>
  container.queryAll((node) => node.props.testID === 'phosphor-react-native-caret-right-regular');

test('своё: «Вы», а буква в круге из имени', async () => {
  const { container } = await renderUI(row());
  expect(byText(container, 'Вы')).toHaveLength(1);
  expect(byText(container, 'Анна')).toHaveLength(0);
  expect(byText(container, 'А')).toHaveLength(1);
});

test('чужое: имя', async () => {
  const { container } = await renderUI(row({ isMe: false, authorName: 'Максим' }));
  expect(byText(container, 'Максим')).toHaveLength(1);
  expect(byText(container, 'Вы')).toHaveLength(0);
});

test.each([
  ['С зарплаты', '28 декабря, С зарплаты'],
  ['  С зарплаты ', '28 декабря, С зарплаты'],
  ['   ', '28 декабря'],
  ['', '28 декабря'],
  [undefined, '28 декабря'],
])('заметка %j: %s', async (note, subtitle) => {
  const { container } = await renderUI(row({ note }));
  expect(byText(container, subtitle)).toHaveLength(1);
  expect(root(container).props['aria-label']).toBe(`Вы, ${subtitle}, 100 рублей`);
});

test('вид из макета, сумма без знака', async () => {
  const { container } = await renderUI(row());
  expect(flatStyle(root(container))).toMatchObject({ minHeight: 60, gap: 12 });
  expect(flatStyle(byText(container, '100,00')[0])).toMatchObject({
    color: '#14211D',
    fontSize: 16,
    fontFamily: 'GolosText_600SemiBold',
  });
});

test('без onPress нет стрелки, кнопки и обработчика', async () => {
  const { container } = await renderUI(row());
  expect(carets(container)).toHaveLength(0);
  expect(byRole(container, 'button')).toHaveLength(0);
  expect(container.queryAll((node) => 'onClick' in node.props)).toHaveLength(0);
  expect(root(container).props.accessible).toBe(true);
});

test('нажимаемая: одна кнопка с фразой и стрелка', async () => {
  const onPress = jest.fn();
  const { container } = await renderUI(row({ onPress, note: 'С зарплаты' }));
  const buttons = byRole(container, 'button');
  expect(buttons).toHaveLength(1);
  expect(buttons[0].props.accessibilityLabel).toBe('Вы, 28 декабря, С зарплаты, 100 рублей');
  expect(carets(container)[0].props).toMatchObject({ width: 18, color: '#5A6862' });
  await press(buttons[0]);
  expect(onPress).toHaveBeenCalledTimes(1);
});
