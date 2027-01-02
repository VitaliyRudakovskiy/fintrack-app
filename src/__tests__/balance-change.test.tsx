import type { ComponentProps } from 'react';
import type { TestInstance } from 'test-renderer';

import { BalanceChange } from '@/components/ui/BalanceChange';
import { LayerStack } from '@/components/ui/MoneyLayer';
import { byRole, byText, flatStyle, press, renderUI } from '@/test-utils/render';

type Props = ComponentProps<typeof BalanceChange>;

// Мигание скелета иначе не останавливается после теста.
beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

const change = (props: Partial<Props> = {}) => (
  <BalanceChange
    label="Мой баланс"
    fromCents={128450}
    toCents={124180}
    variant="inline"
    tone="personal"
    {...props}
  />
);

const glyphs = (container: TestInstance, name: string) =>
  container.queryAll((node) => node.props.testID === `phosphor-react-native-${name}-regular`);
const spoken = (container: TestInstance) =>
  container
    .queryAll((node) => String(node.props['aria-label']).startsWith('Мой баланс'))
    .map((node) => node.props['aria-label']);
/** Все видимые суммы по порядку. */
const amounts = (container: TestInstance) =>
  container
    .queryAll((node) => /^[−\d]/.test(String(node.children[0])))
    .map((node) => node.children[0]);

describe.each(['inline', 'layer'] as const)('%s', (variant) => {
  test.each<[string, Partial<Props>, string[], number, string]>([
    [
      'было и станет',
      {},
      ['1\u00A0284,50', '1\u00A0241,80'],
      1,
      'Мой баланс: было 1284 рубля 50 копеек, станет 1241 рубль 80 копеек',
    ],
    [
      'только текущая',
      { toCents: undefined },
      ['1\u00A0284,50'],
      0,
      'Мой баланс: 1284 рубля 50 копеек',
    ],
    [
      'в минус до нуля',
      { fromCents: -1000, toCents: 0 },
      ['−10,00', '0,00'],
      1,
      'Мой баланс: было минус 10 рублей, станет 0 рублей',
    ],
  ])('%s', async (_name, props, texts, arrows, phrase) => {
    const { container } = await renderUI(change({ variant, ...props }));
    expect(amounts(container)).toEqual(texts);
    expect(glyphs(container, 'arrow-right')).toHaveLength(arrows);
    expect(spoken(container)).toEqual([phrase]);
    expect(byRole(container, 'button')).toHaveLength(0);
  });

  test.each([null, undefined])('загрузка (%s): скелет вместо сумм, фраза одна', async (fromCents) => {
    const { container } = await renderUI(change({ variant, fromCents }));
    expect(amounts(container)).toEqual([]);
    expect(byText(container, 'Мой баланс')).toHaveLength(1);
    expect(spoken(container)).toEqual(['Мой баланс: загрузка']);
    const [skeleton] = byRole(container, 'progressbar');
    expect(flatStyle(skeleton)).toMatchObject({
      width: 80,
      height: 16,
      backgroundColor: '#FFFFFF24',
    });
    expect(skeleton.parent?.props['aria-hidden']).toBe(true);
  });

  test('нажимаемая: одна кнопка с фразой, стрелка только при showCaret', async () => {
    const onPress = jest.fn();
    const { container, rerender } = await renderUI(change({ variant, onPress }));
    const buttons = byRole(container, 'button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0].props.accessibilityLabel).toMatch(/^Мой баланс: было/);
    expect(glyphs(container, 'caret-down')).toHaveLength(0);
    await press(buttons[0]);
    expect(onPress).toHaveBeenCalledTimes(1);

    await rerender(change({ variant, onPress, showCaret: true }));
    expect(glyphs(container, 'caret-down')).toHaveLength(1);
  });

  test('сокращается подпись, а не суммы', async () => {
    const { container } = await renderUI(change({ variant }));
    const [label] = byText(container, 'Мой баланс');
    expect(label.props.numberOfLines).toBe(1);
    const labelBox = flatStyle(label.parent!);
    expect(labelBox).toMatchObject(
      variant === 'inline' ? { flexShrink: 1, minWidth: 32 } : { flexBasis: 0, minWidth: 92 },
    );
    const group = byText(container, '1\u00A0241,80')[0].parent!.parent!;
    expect(flatStyle(group)).toMatchObject({
      flexShrink: 0,
      flexWrap: 'wrap',
      maxWidth: variant === 'inline' ? '85%' : '100%',
    });
  });
});

test('inline: стили и цвета тона', async () => {
  const { container } = await renderUI(change({ tone: 'savings', showCaret: true }));
  expect(flatStyle(container.children[0] as TestInstance)).toMatchObject({ minHeight: 44 });
  expect(flatStyle(byText(container, 'Мой баланс')[0])).toMatchObject({
    fontSize: 15,
    color: '#5E470D',
  });
  expect(flatStyle(byText(container, '1\u00A0284,50')[0])).toMatchObject({ color: '#5E470D' });
  expect(flatStyle(byText(container, '1\u00A0241,80')[0])).toMatchObject({
    color: '#2E2205',
    fontFamily: 'GolosText_600SemiBold',
  });
  expect(glyphs(container, 'arrow-right')[0].props).toMatchObject({ width: 16, color: '#5E470D' });
  expect(glyphs(container, 'caret-down')[0].props).toMatchObject({ width: 16, color: '#2E2205' });
});

test('layer: слой своего тона, в стопке ложится на предыдущий', async () => {
  const { container } = await renderUI(
    <LayerStack roundedTop roundedBottom>
      {change({ variant: 'layer' })}
      {change({ variant: 'layer', tone: 'goal' })}
    </LayerStack>,
  );
  const layers = container
    .queryAll((node) => ['#1B4D3E', '#BBD3E8'].includes(flatStyle(node)?.backgroundColor))
    .map(flatStyle);
  expect(layers).toEqual([
    expect.objectContaining({ backgroundColor: '#1B4D3E', paddingBottom: 28 }),
    expect.objectContaining({ marginTop: -28, borderBottomLeftRadius: 28 }),
  ]);
  const [row] = container.queryAll((node) => flatStyle(node)?.minHeight === 60);
  expect(flatStyle(row).paddingHorizontal).toBe(18);
  expect(flatStyle(byText(container, '1\u00A0241,80')[0])).toMatchObject({ fontSize: 20 });
});
