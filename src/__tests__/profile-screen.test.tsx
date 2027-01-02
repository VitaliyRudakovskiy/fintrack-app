import { router } from 'expo-router';
import { act, useEffect as mockUseEffect } from 'react';
import type { TestInstance } from 'test-renderer';

import { getMe, type Profile } from '@/api/auth';
import { getCategories, type Category } from '@/api/categories';
import { getProfiles } from '@/api/profiles';
import ProfileScreen from '@/app/profile';
import { salaryDatesLabel } from '@/lib/salaryDates';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

jest.mock('expo-router', () => ({
  router: { navigate: jest.fn() },
  useFocusEffect: (effect: () => void) => mockUseEffect(effect, [effect]),
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('@/api/auth', () => ({ getMe: jest.fn() }));
jest.mock('@/api/profiles', () => ({ getProfiles: jest.fn() }));
jest.mock('@/api/categories', () => ({ getCategories: jest.fn() }));

const ME = {
  id: 2,
  name: 'Анна',
  login: 'anna',
  color: '#8A3B5C',
  salary_dates: [20, 5],
} as Profile;
const PROFILES = [
  { id: 1, name: 'Максим', color: '#2B6590' },
  { id: 2, name: 'Анна', color: '#8A3B5C' },
];
const CATEGORIES = [{ type: 'expense' }, { type: 'expense' }, { type: 'income' }] as Category[];
const SHARED = 'Копилка и цели у вас общие';
const ERROR = 'Не удалось загрузить';
const failure = new Error('нет сети');

const loadMe = jest.mocked(getMe);
const loadProfiles = jest.mocked(getProfiles);
const loadCategories = jest.mocked(getCategories);

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(router.navigate).mockClear();
  loadMe.mockReset().mockResolvedValue(ME);
  loadProfiles.mockReset().mockResolvedValue(PROFILES);
  loadCategories.mockReset().mockResolvedValue(CATEGORIES);
});

afterEach(() => {
  jest.useRealTimers();
});

const show = () => renderScreen(<ProfileScreen />);
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const labels = (container: TestInstance) =>
  byRole(container, 'button').map((node) => node.props.accessibilityLabel);
const button = (container: TestInstance, label: string) =>
  byRole(container, 'button').find((node) => node.props.accessibilityLabel === label)!;

test.each([
  [[], 'Не заданы'],
  [[5], '5'],
  [[20, 5], '5 и 20'],
  [[5, 5], '5'],
  [[20, 1, 10], '1, 10 и 20'],
])('дни зарплаты %j: «%s»', (days, expected) => {
  expect(salaryDatesLabel(days)).toBe(expected);
});

test('профиль, строки и второй человек; нажимаются все строки, кроме дней зарплаты', async () => {
  const { container } = await show();
  for (const text of [
    'Анна',
    'Логин: anna',
    'Дни зарплаты',
    'Задаёт администратор',
    '5 и 20',
    'Максим',
    SHARED,
  ]) {
    expect([text, sees(container, text)]).toEqual([text, true]);
  }
  expect(labels(container)).toEqual([
    'Назад',
    'Категории, 3',
    'Внести начальный остаток',
    'Тема, Как в системе',
    'Выйти',
  ]);
  await press(button(container, 'Категории, 3'));
  await press(button(container, 'Внести начальный остаток'));
  expect(jest.mocked(router.navigate).mock.calls).toEqual([['/categories'], ['/opening-balance']]);
});

test('строка «Тема» открывает панель и показывает новый выбор', async () => {
  const { container } = await show();
  await press(button(container, 'Тема, Как в системе'));
  await press(button(container, 'Тёмная'));
  expect(labels(container)).toContain('Тема, Тёмная');
});

test('профиль один: карточки нет', async () => {
  loadProfiles.mockResolvedValue([PROFILES[1]]);
  const { container } = await show();
  expect(sees(container, 'Анна')).toBe(true);
  expect(sees(container, SHARED)).toBe(false);
});

test('загрузка, ошибка профиля, «Повторить»', async () => {
  const slow = deferred<Profile>();
  loadMe.mockReturnValueOnce(slow.promise);
  const { container } = await show();
  expect(byRole(container, 'progressbar').length).toBeGreaterThan(0);
  await act(async () => slow.reject(failure));
  await wait(0);
  expect(sees(container, ERROR)).toBe(true);
  // Тема и выход не зависят от сервера.
  expect(labels(container)).toEqual(['Назад', 'Повторить', 'Тема, Как в системе', 'Выйти']);

  const again = deferred<Profile>();
  loadMe.mockReturnValueOnce(again.promise);
  await press(button(container, 'Повторить'));
  expect(button(container, 'Повторить').props.accessibilityState).toMatchObject({ busy: true });
  await act(async () => again.resolve(ME));
  await wait(0);
  expect(sees(container, ERROR)).toBe(false);
  expect(sees(container, 'Логин: anna')).toBe(true);
  expect(loadProfiles).toHaveBeenCalledTimes(1);
});

test('категории и профили грузятся: числа и карточки ещё нет', async () => {
  loadCategories.mockReturnValue(new Promise(() => {}));
  loadProfiles.mockReturnValue(new Promise(() => {}));
  const { container } = await show();
  expect(labels(container)).toContain('Категории');
  expect(sees(container, SHARED)).toBe(false);
  expect(sees(container, ERROR)).toBe(false);
});

test('категории и профили не загрузились: одна ошибка, повтор перечитывает оба', async () => {
  loadCategories.mockRejectedValueOnce(failure);
  loadProfiles.mockRejectedValueOnce(failure);
  const { container } = await show();
  expect(byRole(container, 'alert')).toHaveLength(1);
  expect(sees(container, 'Логин: anna')).toBe(true);
  await press(button(container, 'Повторить'));
  await wait(0);
  expect(byRole(container, 'alert')).toHaveLength(0);
  expect(labels(container)).toContain('Категории, 3');
  expect(sees(container, SHARED)).toBe(true);
  expect(loadMe).toHaveBeenCalledTimes(1);
});
