import type { TestInstance } from 'test-renderer';

import { getMe } from '@/api/auth';
import { getCategories } from '@/api/categories';
import { getSavings } from '@/api/savings';
import CategoryPresetsScreen from '@/app/categories/presets';
import { GoalRow } from '@/components/goal/GoalRow';
import { SourceSheet } from '@/components/operation/SourceSheet';
import { DayHeader } from '@/components/operations/DayHeader';
import { CategoryBar } from '@/components/report/CategoryBar';
import { BalanceChange } from '@/components/ui/BalanceChange';
import { ListRow } from '@/components/ui/ListRow';
import { TabBar } from '@/components/ui/TabBar';
import { TransactionRow } from '@/components/ui/TransactionRow';
import { byRole, byText, flatStyle, renderUI, setFontScale } from '@/test-utils/render';
import { renderScreen } from '@/test-utils/screen';

jest.mock('expo-router', () => ({
  router: { canGoBack: () => true, back: jest.fn(), navigate: jest.fn() },
  useNavigation: () => ({ setOptions: jest.fn() }),
  usePreventRemove: jest.fn(),
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: jest.fn() }) }));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('@/api/auth', () => ({ getMe: jest.fn() }));
jest.mock('@/api/savings', () => ({ getSavings: jest.fn() }));
jest.mock('@/api/categories', () => ({ createCategory: jest.fn(), getCategories: jest.fn() }));

const MAX = 999999999;
const LARGE = [1.3, 2];
const noop = () => {};

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(getCategories).mockResolvedValue([]);
  jest.mocked(getMe).mockResolvedValue({ id: 1, balance_cents: -MAX } as never);
  jest.mocked(getSavings).mockResolvedValue({ balance_cents: MAX, updated_at: '' });
});

afterEach(() => {
  setFontScale(1);
  jest.useRealTimers();
});

const transaction = (
  <TransactionRow
    categoryName="Коммунальные услуги и связь"
    icon={null}
    color={null}
    subtitle="Длинная заметка"
    amountCents={MAX}
    type="expense"
    authorName="Анна"
    authorColor="#C2543A"
  />
);
const goal = (
  <GoalRow
    goal={{ id: 1, name: 'Отпуск', current_cents: MAX, target_cents: null, status: 'active' } as never}
    last
    onPress={noop}
  />
);
const category = (
  <CategoryBar
    name="Продукты"
    icon={null}
    color={null}
    percentLabel="33%"
    amountCents={MAX}
    share={1}
    onPress={noop}
  />
);
const ROWS = [
  ['операция', transaction, '−9\u00A0999\u00A0999,99', 'Коммунальные услуги и связь'],
  ['цель', goal, '9\u00A0999\u00A0999,99', 'Отпуск'],
  ['категория отчёта', category, '9\u00A0999\u00A0999,99', 'Продукты'],
] as const;

/** Ближайший предок с переносом: в нём сумма уходит под название. */
function wrapper(node: TestInstance): TestInstance | null {
  for (let at = node.parent; at; at = at.parent) {
    if (flatStyle(at)?.flexWrap === 'wrap') return at;
  }
  return null;
}

describe.each(ROWS)('строка с суммой: %s', (_name, row, amount, title) => {
  test.each(LARGE)('%s: сумма не сжимается, а переносится под название', async (scale) => {
    setFontScale(scale);
    const { container } = await renderUI(row);
    const [sum] = byText(container, amount);
    const line = wrapper(sum)!;
    const [main, end] = line.children as TestInstance[];
    expect(byText(main, title)).toHaveLength(1);
    // Столько места остаётся названию; если его нет, строка переносится.
    expect(flatStyle(main).flexBasis).toBeCloseTo(96 * scale);
    expect(byText(end, amount)).toHaveLength(1);
    expect(flatStyle(end)).toMatchObject({ flexShrink: 0, maxWidth: '100%' });
  });

  test('1: сумма в той же строке, место делят как раньше', async () => {
    const { container } = await renderUI(row);
    const [main] = wrapper(byText(container, amount)[0])!.children as TestInstance[];
    expect(flatStyle(main)).toMatchObject({ flex: 1, minWidth: 0 });
    expect(flatStyle(main)).not.toHaveProperty('flexBasis');
  });
});

test.each(LARGE)('%s: значение строки видно целиком', async (scale) => {
  setFontScale(scale);
  const value = '9\u00A0999\u00A0999,99';
  const { container } = await renderUI(<ListRow title="Накопили к закрытию" value={value} />);
  const [node] = byText(container, value);
  expect(node.props.numberOfLines).toBeUndefined();
  expect(flatStyle(node.parent!)).toMatchObject({ flexShrink: 0, maxWidth: '100%' });
});

test.each(LARGE)('%s: «было → станет» встаёт под подпись', async (scale) => {
  setFontScale(scale);
  const { container } = await renderUI(
    <BalanceChange variant="inline" tone="personal" label="Мой баланс" fromCents={MAX} toCents={-MAX} />,
  );
  const [label] = byText(container, 'Мой баланс');
  expect(flatStyle(wrapper(label)!)).toMatchObject({ flexWrap: 'wrap' });
  expect(flatStyle(label.parent!)).toMatchObject({ maxWidth: '100%' });
  expect(byText(container, '−9\u00A0999\u00A0999,99')).toHaveLength(1);
});

test.each(LARGE)('%s: день и его итог не сжимают друг друга', async (scale) => {
  setFontScale(scale);
  const { container } = await renderUI(<DayHeader label="Сегодня" totalCents={-MAX} first />);
  const [label] = byText(container, 'Сегодня');
  expect(flatStyle(label.parent!).flexBasis).toBeCloseTo(68 * scale);
  expect(wrapper(label)).not.toBeNull();
});

test.each(LARGE)('%s: остаток в «Откуда списать» сам подбирает размер', async (scale) => {
  setFontScale(scale);
  const { container } = await renderScreen(
    <SourceSheet value="personal" amountCents={0} onSelect={noop} visible onClose={noop} />,
  );
  const spoken = ['минус 9999999 рублей 99 копеек', '9999999 рублей 99 копеек'];
  for (const label of spoken) {
    const [amount] = container.queryAll((node) => node.props['aria-label'] === label);
    expect(flatStyle(amount.parent!)).toMatchObject({ flexBasis: '100%', maxWidth: '100%' });
  }
});

test.each(LARGE)('%s: подписи меню не растут', async (scale) => {
  setFontScale(scale);
  const { container } = await renderUI(<TabBar active="home" onSelect={noop} onAdd={noop} />);
  for (const label of ['Главная', 'Операции', 'Накопления', 'Отчёт']) {
    expect(byText(container, label)[0].props.maxFontSizeMultiplier).toBe(1);
  }
});

test.each([
  [1, '50%'],
  [1.2, '50%'],
  [1.3, '100%'],
  [2, '100%'],
])('%s: карточка готового набора занимает %s', async (scale, width) => {
  setFontScale(scale);
  const { container } = await renderScreen(<CategoryPresetsScreen />);
  const cards = byRole(container, 'checkbox');
  expect(cards.length).toBeGreaterThan(0);
  for (const card of cards) expect(flatStyle(card.parent!).width).toBe(width);
});
