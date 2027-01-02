import { router } from 'expo-router';
import { act, useEffect as mockUseEffect } from 'react';
import type { TestInstance } from 'test-renderer';

import { getCategories, type Category } from '@/api/categories';
import { queryKeys } from '@/api/keys';
import { getProfiles } from '@/api/profiles';
import { getTransactions, type Transaction } from '@/api/transactions';
import { RecentOperations } from '@/components/home/RecentOperations';
import { recentSubtitle } from '@/components/home/recentSubtitle';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

jest.mock('expo-router', () => ({
  router: { navigate: jest.fn() },
  useFocusEffect: (effect: () => void) => mockUseEffect(effect, [effect]),
  useIsFocused: () => true,
}));
jest.mock('@/api/transactions', () => ({ getTransactions: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: jest.fn() }) }));
jest.mock('@/api/useMe', () => ({ useMe: () => ({ data: { id: 1, balance_cents: 100 } }) }));
jest.mock('@/api/categories', () => ({ getCategories: jest.fn() }));
jest.mock('@/api/profiles', () => ({ getProfiles: jest.fn() }));

const operation = (id: number, fields: Partial<Transaction> = {}) =>
  ({
    id,
    date: '2026-12-30',
    amount_cents: 1840,
    type: 'expense',
    category_id: 1,
    author_id: 2,
    source: 'manual',
    note: '',
    ...fields,
  }) as Transaction;
const OPERATIONS = [
  operation(3, { note: 'Обед' }),
  operation(2, { type: 'income', category_id: 2, author_id: 1, date: '2026-12-29' }),
];
const CATEGORIES = [
  { id: 1, name: 'Кафе', type: 'expense', icon: 'coffee', color: '#A3541F' },
  { id: 2, name: 'Зарплата', type: 'income', icon: 'briefcase', color: '#26704A' },
] as Category[];
const PROFILES = [
  { id: 1, name: 'Анна', color: '#8A3B5C' },
  { id: 2, name: 'Максим', color: '#2B6590' },
];
const ERROR = 'Не удалось загрузить';
const EMPTY = 'Здесь появятся расходы и доходы';
const failure = new Error('нет сети');

const load = jest.mocked(getTransactions);
const loadCategories = jest.mocked(getCategories);
const loadProfiles = jest.mocked(getProfiles);

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  jest.mocked(router.navigate).mockClear();
  load.mockReset().mockResolvedValue(OPERATIONS);
  loadCategories.mockReset().mockResolvedValue(CATEGORIES);
  loadProfiles.mockReset().mockResolvedValue(PROFILES);
});

afterEach(() => {
  jest.useRealTimers();
});

const show = () => renderScreen(<RecentOperations />);
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const spoken = (container: TestInstance) =>
  byRole(container, 'button')
    .map((node) => String(node.props.accessibilityLabel))
    .filter((label) => /рубл/.test(label));
const tap = (container: TestInstance, label: string) =>
  press(byRole(container, 'button').find((node) => node.props.accessibilityLabel === label)!);

test.each([
  [{ note: ' Обед ' }, 'Обед, сегодня'],
  [{ date: '2026-12-29', note: 'Такси' }, 'Такси, вчера'],
  [{}, 'Сегодня'],
  [{ date: '2026-12-27' }, '27 декабря'],
  [{ date: '2025-12-27' }, '27 декабря 2025'],
  [{ source: 'savings_spend', note: 'Лампы' }, 'Из копилки, сегодня'],
  [{ source: 'savings_spend', date: '2026-12-27' }, 'Из копилки, 27 декабря'],
] as [Partial<Transaction>, string][])('подпись %j: «%s»', (fields, expected) => {
  expect(recentSubtitle(operation(1, fields), '2026-12-30')).toBe(expected);
});

test('пять последних в порядке сервера, с авторами; «Все» открывает «Операции»', async () => {
  const { container } = await show();
  expect(load.mock.calls.map(([filters]) => filters)).toEqual([{ limit: 5 }]);
  expect(spoken(container)).toEqual([
    'Кафе, Обед, сегодня, минус 18 рублей 40 копеек, автор Максим',
    'Зарплата, Вчера, плюс 18 рублей 40 копеек, автор Анна',
  ]);
  await tap(container, 'Кафе, Обед, сегодня, минус 18 рублей 40 копеек, автор Максим');
  expect(sees(container, 'Дата') && sees(container, 'Обед')).toBe(true);
  await tap(container, 'Все операции');
  expect(jest.mocked(router.navigate).mock.calls).toEqual([['/operations']]);
});

test('без профилей строки видны, ошибки нет', async () => {
  loadProfiles.mockRejectedValue(failure);
  const { container } = await show();
  expect(spoken(container)[1]).toBe('Зарплата, Вчера, плюс 18 рублей 40 копеек');
  expect(sees(container, ERROR)).toBe(false);
});

test('загрузка: заголовок на месте, строк и пустого текста нет, пока нет и категорий', async () => {
  const slow = deferred<Category[]>();
  loadCategories.mockReturnValue(slow.promise);
  const { container } = await show();
  expect(sees(container, 'Последние операции')).toBe(true);
  expect(byRole(container, 'progressbar')).toHaveLength(1);
  expect(sees(container, EMPTY)).toBe(false);
  await act(async () => slow.resolve(CATEGORIES));
  await wait(0);
  expect(byRole(container, 'progressbar')).toHaveLength(0);
  expect(spoken(container)).toHaveLength(2);
});

test('операций нет', async () => {
  load.mockResolvedValue([]);
  const { container } = await show();
  expect(sees(container, EMPTY)).toBe(true);
  expect(sees(container, ERROR)).toBe(false);
});

test.each([
  ['операции', load],
  ['категории', loadCategories],
])('не загрузились %s: «Повторить» перечитывает только их', async (_name, request) => {
  (request as jest.Mock).mockRejectedValueOnce(failure);
  const { container } = await show();
  expect(sees(container, ERROR)).toBe(true);
  expect(sees(container, EMPTY)).toBe(false);
  expect(byRole(container, 'progressbar')).toHaveLength(0);
  await tap(container, 'Повторить');
  await wait(0);
  expect(sees(container, ERROR)).toBe(false);
  expect(spoken(container)).toHaveLength(2);
  expect(load.mock.calls.length + loadCategories.mock.calls.length).toBe(3);
});

test('обновление не удалось: прежние строки под полосой ошибки', async () => {
  const { container, client } = await show();
  load.mockRejectedValueOnce(failure);
  await act(async () => client.refetchQueries({ queryKey: queryKeys.transactions.all }));
  await wait(0);
  expect(sees(container, ERROR)).toBe(true);
  expect(spoken(container)).toHaveLength(2);
});

test('категории ещё нет в списке: он перечитан один раз, строка не пропадает', async () => {
  load.mockResolvedValue([operation(4, { category_id: 9 })]);
  const { container, client } = await show();
  await wait(0);
  expect(sees(container, 'Категория')).toBe(true);
  expect(loadCategories).toHaveBeenCalledTimes(2);

  const fresh = [...CATEGORIES, { ...CATEGORIES[0], id: 9, name: 'Питомец' }];
  loadCategories.mockResolvedValue(fresh);
  await act(async () => client.refetchQueries({ queryKey: queryKeys.categories }));
  await wait(0);
  expect(sees(container, 'Питомец')).toBe(true);
  expect(loadCategories).toHaveBeenCalledTimes(3);
});
