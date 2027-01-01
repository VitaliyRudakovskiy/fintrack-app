import type { ComponentProps } from 'react';
import { useColorScheme } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { TransactionRow } from '@/components/ui/TransactionRow';
import { byRole, byText, flatStyle, press, pressIn, renderUI } from '@/test-utils/render';

const deviceScheme = jest.mocked(useColorScheme);

afterEach(() => {
  deviceScheme.mockReturnValue('light');
});

const row = (props: Partial<ComponentProps<typeof TransactionRow>> = {}) => (
  <TransactionRow
    categoryName="Продукты"
    icon="shopping-cart"
    color="#26704A"
    subtitle="Евроопт"
    amountCents={4270}
    type="expense"
    authorName="Анна"
    authorColor="#8A3B5C"
    {...props}
  />
);

const root = (container: TestInstance) => container.children[0] as TestInstance;
const spoken = (container: TestInstance) => root(container).props['aria-label'];
const glyph = (container: TestInstance, name: string) =>
  container.queryAll((node) => node.props.testID === `phosphor-react-native-${name}`)[0]?.props;

test.each([
  ['expense', 4270, '−42,70', '#14211D'],
  ['expense', -4270, '−42,70', '#14211D'],
  ['income', 210000, '+2\u00A0100,00', '#1B7446'],
  ['income', -210000, '+2\u00A0100,00', '#1B7446'],
] as const)('%s %d: %s', async (type, amountCents, text, color) => {
  const { container } = await renderUI(row({ type, amountCents }));
  const [amount] = byText(container, text);
  expect(flatStyle(amount)).toMatchObject({
    color,
    fontSize: 16,
    fontFamily: 'GolosText_600SemiBold',
    fontVariant: ['tabular-nums'],
  });
});

test.each<[string, Partial<ComponentProps<typeof TransactionRow>>, string]>([
  ['расход', {}, 'Продукты, Евроопт, минус 42 рубля 70 копеек, автор Анна'],
  [
    'доход',
    { type: 'income', amountCents: 210000, categoryName: 'Зарплата', subtitle: 'Аванс' },
    'Зарплата, Аванс, плюс 2100 рублей, автор Анна',
  ],
  ['без подписи', { subtitle: undefined }, 'Продукты, минус 42 рубля 70 копеек, автор Анна'],
  ['пустая подпись', { subtitle: '' }, 'Продукты, минус 42 рубля 70 копеек, автор Анна'],
  ['без автора', { authorName: ' ' }, 'Продукты, Евроопт, минус 42 рубля 70 копеек'],
])('фраза, %s', async (_name, props, phrase) => {
  const { container } = await renderUI(row(props));
  expect(spoken(container)).toBe(phrase);
});

test('значок и буква автора в озвучивание не попадают', async () => {
  const { container } = await renderUI(row({ onPress: () => {} }));
  const [leading] = container.queryAll((node) => node.props['aria-hidden'] === true);
  expect(byText(leading, 'А')).toHaveLength(1);
});

test('длинные тексты сокращаются, сумма нет', async () => {
  const { container } = await renderUI(row());
  for (const text of ['Продукты', 'Евроопт']) {
    const [node] = byText(container, text);
    expect(node.props.numberOfLines).toBe(1);
    expect(node.parent && flatStyle(node.parent)).toMatchObject({ flex: 1, minWidth: 0 });
  }
  const [amount] = byText(container, '−42,70');
  expect(amount.parent && flatStyle(amount.parent).flexShrink).toBe(0);
});

test('размеры из макета, без боковых полей', async () => {
  const { container } = await renderUI(row());
  const style = flatStyle(root(container));
  expect(style).toMatchObject({ minHeight: 64, gap: 12 });
  expect(style).not.toHaveProperty('paddingHorizontal');
  const [plate] = container.queryAll((node) => flatStyle(node)?.width === 44);
  expect(flatStyle(plate)).toMatchObject({ height: 44, borderRadius: 14 });
  const [author] = container.queryAll((node) => flatStyle(node)?.left === 29);
  expect(flatStyle(author)).toMatchObject({ position: 'absolute', top: 29 });
  expect(byText(author, 'А')).toHaveLength(1);
  // Обводка цветом фона отделяет круг от плитки.
  const [ring] = author.queryAll((node) => flatStyle(node)?.top === -2);
  expect(flatStyle(ring)).toMatchObject({ left: -2, backgroundColor: '#FFFFFF' });
});

test('значок: цвет категории по теме, замена без значка и цвета', async () => {
  const { container, rerender } = await renderUI(row());
  expect(glyph(container, 'shopping-cart-regular')).toMatchObject({ width: 22, color: '#26704A' });
  await rerender(row({ icon: null, color: null }));
  expect(glyph(container, 'dots-three-outline-regular').color).toBe('#4F5E58');
  deviceScheme.mockReturnValue('dark');
  await rerender(row());
  expect(glyph(container, 'shopping-cart-regular').color).toBe('#77C79C');
});

test('без onPress это не кнопка, с ним нажимается и бледнеет', async () => {
  jest.useFakeTimers();
  try {
    const onPress = jest.fn();
    const { container, rerender } = await renderUI(row());
    expect(byRole(container, 'button')).toHaveLength(0);
    expect(root(container).props.accessible).toBe(true);

    await rerender(row({ onPress }));
    const [button] = byRole(container, 'button');
    expect(button.props.accessibilityLabel).toBe(
      'Продукты, Евроопт, минус 42 рубля 70 копеек, автор Анна',
    );
    await press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
    await pressIn(button);
    expect(flatStyle(button).opacity).toBe(0.7);
  } finally {
    jest.useRealTimers();
  }
});
