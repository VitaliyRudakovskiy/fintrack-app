import type { TestInstance } from 'test-renderer';

import { getMe } from '@/api/auth';
import type { Transaction } from '@/api/transactions';
import { OperationSheet } from '@/components/operation/OperationSheet';
import { byRole, byText } from '@/test-utils/render';
import { renderScreen, wait } from '@/test-utils/screen';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('@/api/auth', () => ({ getMe: jest.fn() }));
jest.mock('@/api/categories', () => ({
  getCategories: async () => [
    { id: 1, name: 'Продукты', type: 'expense', icon: 'shopping-cart', color: '#26734A' },
  ],
}));
jest.mock('@/api/profiles', () => ({
  getProfiles: async () => [
    { id: 1, name: 'Анна', color: '#8A3B5C' },
    { id: 2, name: 'Максим', color: '#2B5F8A' },
    { id: 3, name: 'John', color: '#2B5F8A' },
  ],
}));

const OPERATION: Transaction = {
  id: 7,
  amount_cents: 4270,
  type: 'expense',
  category_id: 1,
  date: '2026-12-30',
  note: 'Евроопт',
  author_id: 1,
  source: 'manual',
  created_at: '',
};
const onClose = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
  jest
    .mocked(getMe)
    .mockReset()
    .mockResolvedValue({ id: 1 } as never);
});

afterEach(() => {
  jest.useRealTimers();
});

const sheet = (operation: Transaction | null) => (
  <OperationSheet operation={operation} onClose={onClose} />
);
const show = (fields: Partial<Transaction> = {}) =>
  renderScreen(sheet({ ...OPERATION, ...fields }));
const rows = (container: TestInstance) =>
  container
    .queryAll((node) =>
      /^(Дата|Кто записал|Откуда|Куда|Заметка), /.test(String(node.props['aria-label'])),
    )
    .map((node) => node.props['aria-label']);
const title = (container: TestInstance) => byRole(container, 'header')[0].children.join('');
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;

const DATE = 'Дата, 30 декабря 2026';
const NOTE = 'Заметка, Евроопт';

test.each<[string, Partial<Transaction>, string, string[]]>([
  ['свой расход', {}, '−42,70', ['Кто записал, Вы', 'Откуда, Мой баланс']],
  ['свой доход', { type: 'income' }, '+42,70', ['Кто записал, Вы', 'Куда, Мой баланс']],
  [
    'своя трата из копилки',
    { source: 'savings_spend' },
    '−42,70',
    ['Кто записал, Вы', 'Откуда, Общая копилка'],
  ],
  ['чужой расход', { author_id: 2 }, '−42,70', ['Кто записал, Максим', 'Откуда, Баланс Максима']],
  [
    'чужой доход, имя не склоняется',
    { author_id: 3, type: 'income' },
    '+42,70',
    ['Кто записал, John', 'Куда, Баланс: John'],
  ],
  [
    'чужая трата из копилки',
    { author_id: 2, source: 'savings_spend' },
    '−42,70',
    ['Кто записал, Максим', 'Откуда, Общая копилка'],
  ],
  ['автор неизвестен', { author_id: 9 }, '−42,70', []],
])('%s', async (_name, fields, amount, lines) => {
  const { container } = await show(fields);
  expect(title(container)).toBe('Продукты');
  expect(sees(container, amount)).toBe(true);
  expect(rows(container)).toEqual([DATE, ...lines, NOTE]);
});

test.each(['', '   '])('заметка «%s»: строки нет', async (note) => {
  const { container } = await show({ note });
  expect(rows(container)).toHaveLength(3);
});

test('длинная заметка показана целиком', async () => {
  const note = 'слово '.repeat(83).trim();
  const { container } = await show({ note });
  expect(byText(container, note)[0].props.numberOfLines).toBeUndefined();
});

test('своего профиля ещё нет: двух строк нет; категории нет: «Операция»', async () => {
  jest.mocked(getMe).mockReturnValue(new Promise(() => {}));
  const { container } = await show({ category_id: 5 });
  expect(title(container)).toBe('Операция');
  expect(rows(container)).toEqual([DATE, NOTE]);
});

test('пока панель уезжает, операция на месте', async () => {
  const { container, rerender } = await renderScreen(sheet(null));
  expect(byRole(container, 'header')).toHaveLength(0);
  await rerender(sheet(OPERATION));
  await wait(1000);
  expect(title(container)).toBe('Продукты');
  await rerender(sheet(null));
  expect(title(container)).toBe('Продукты');
  await wait(1000);
  expect(byRole(container, 'header')).toHaveLength(0);
});
