import type { TestInstance } from 'test-renderer';

import { getCategories, type TransactionType } from '@/api/categories';
import type { CategoryTotal } from '@/api/reports';
import { CategoryBreakdown } from '@/components/report/CategoryBreakdown';
import { byRole, byText, flatStyle, press } from '@/test-utils/render';
import { renderScreen, wait } from '@/test-utils/screen';
import { palettes } from '@/theme/colors';

jest.mock('@/api/categories', () => ({ getCategories: jest.fn() }));

const loadCategories = jest.mocked(getCategories);
const onTypeChange = jest.fn();
const onOpen = jest.fn();

const total = (category_id: number, name: string, amount_cents: number, type = 'expense') =>
  ({ category_id, name, type, amount_cents }) as CategoryTotal;
const TOTALS = [
  total(2, 'Кафе', 15500),
  total(1, 'Жильё', 62000),
  total(3, 'Без значка', 300),
  total(4, 'Зарплата', 210000, 'income'),
];

beforeEach(() => {
  jest.useFakeTimers();
  onTypeChange.mockClear();
  onOpen.mockClear();
  loadCategories.mockReset().mockResolvedValue([
    { id: 1, name: 'Жильё', type: 'expense', icon: 'house', color: '#6B5744' },
    { id: 2, name: 'Кафе', type: 'expense', icon: 'coffee', color: '#A4541A' },
    { id: 3, name: 'Без значка', type: 'expense', icon: null, color: null },
  ] as never);
});

afterEach(() => {
  jest.useRealTimers();
});

const show = async (totals: CategoryTotal[] | undefined, type: TransactionType = 'expense') =>
  (
    await renderScreen(
      <CategoryBreakdown totals={totals} type={type} onTypeChange={onTypeChange} onOpen={onOpen} />,
    )
  ).container;
const spoken = (container: TestInstance) =>
  container
    .queryAll((node) => /рубл/.test(String(node.props.accessibilityLabel)))
    .map((node) => node.props.accessibilityLabel);
const bars = (container: TestInstance) =>
  container.queryAll((node) => node.props.testID === 'category-bar').map(flatStyle);

test('строки нужного типа по убыванию, озвучены одной фразой, открывают свою категорию', async () => {
  const container = await show(TOTALS);
  expect(spoken(container)).toEqual([
    'Жильё, 620 рублей, 80 процентов',
    'Кафе, 155 рублей, 20 процентов',
    'Без значка, 3 рубля, меньше 1 процента',
  ]);
  const rows = byRole(container, 'button');
  expect(rows.map((node) => node.props.accessibilityLabel)).toEqual(spoken(container));
  await press(rows[1]);
  expect(onOpen.mock.calls).toEqual([[2]]);
});

test('самая большая полоса во всю ширину, остальные по сумме, у всех цвет категории', async () => {
  const styles = bars(await show(TOTALS));
  expect(styles.map(({ width }) => width)).toEqual([
    '100%',
    '25%',
    expect.stringMatching(/^0\.48/),
  ]);
  expect(styles.map(({ backgroundColor }) => backgroundColor)).toEqual([
    '#6B5744',
    '#A4541A',
    palettes.light['cat-other'],
  ]);
  expect(styles[2].minWidth).toBe(8);
});

test('вкладки', async () => {
  const container = await show(TOTALS, 'income');
  expect(spoken(container)).toEqual(['Зарплата, 2100 рублей, 100 процентов']);
  await press(byRole(container, 'tab')[0]);
  expect(onTypeChange.mock.calls).toEqual([['expense']]);
});

test.each([
  ['expense', 'За этот период расходов нет'],
  ['income', 'За этот период доходов нет'],
] as const)('пусто: %s', async (type, text) => {
  const container = await show([], type);
  expect(byText(container, text)).toHaveLength(1);
});

test('загрузка: скелеты, пока нет и отчёта, и категорий', async () => {
  expect(byRole(await show(undefined), 'progressbar')).toHaveLength(1);
  loadCategories.mockReturnValue(new Promise(() => {}));
  const container = await show(TOTALS);
  expect(byRole(container, 'progressbar')).toHaveLength(1);
  expect(spoken(container)).toHaveLength(0);
});

test('категории не загрузились: строки с запасным цветом, «Повторить» возвращает свой', async () => {
  loadCategories.mockRejectedValueOnce(new Error('нет сети'));
  const container = await show(TOTALS);
  expect(byText(container, 'Не удалось загрузить')).toHaveLength(1);
  expect(spoken(container)).toHaveLength(3);
  expect(bars(container)[0].backgroundColor).toBe(palettes.light['cat-other']);
  await press(byRole(container, 'button')[0]);
  await wait(0);
  expect(byText(container, 'Не удалось загрузить')).toHaveLength(0);
  expect(bars(container)[0].backgroundColor).toBe('#6B5744');
});
