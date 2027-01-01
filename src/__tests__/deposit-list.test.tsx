import { act, createElement as mockCreateElement, type ComponentProps } from 'react';
import type { ScrollView } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { getMe } from '@/api/auth';
import type { Deposit } from '@/api/deposits';
import { getProfiles } from '@/api/profiles';
import { getSavings, getSavingsDeposits } from '@/api/savings';
import SavingsDepositsScreen from '@/app/savings/deposits';
import { useFocusEffectMock as mockFocusEffect } from '@/test-utils/focus';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

type ScrollProps = ComponentProps<typeof ScrollView> & {
  onRefresh: () => Promise<void>;
  onEndReached?: (info: { distanceFromEnd: number }) => void;
};
let mockScroll: ScrollProps;
jest.mock('@/components/ui/RefreshScrollView', () => ({
  RefreshScrollView: (props: ScrollProps) => {
    mockScroll = props;
    return mockCreateElement('ScrollView', null, props.children);
  },
}));
jest.mock('expo-router', () => ({
  router: {},
  useFocusEffect: (effect: () => void) => mockFocusEffect(effect),
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: jest.fn() }) }));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('@/api/auth', () => ({ getMe: jest.fn() }));
jest.mock('@/api/profiles', () => ({ getProfiles: jest.fn() }));
jest.mock('@/api/savings', () => ({ getSavings: jest.fn(), getSavingsDeposits: jest.fn() }));

const loadMe = jest.mocked(getMe);
const loadProfiles = jest.mocked(getProfiles);
const loadSavings = jest.mocked(getSavings);
const load = jest.mocked(getSavingsDeposits);

const ERROR = 'Не удалось загрузить';
const EMPTY = 'Пополнений пока нет';
const SUM = 'Сейчас в копилке 3\u00A0450,00';
const failure = new Error('нет сети');

const deposit = (id: number, fields: Partial<Deposit> = {}): Deposit => ({
  id,
  amount_cents: 10000,
  note: '',
  author_id: 1,
  created_at: '2026-12-20T10:00:00Z',
  ...fields,
});

let server: Deposit[];

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  loadMe.mockReset().mockResolvedValue({ id: 1, name: 'Анна', color: '#8A3B5C' } as never);
  loadProfiles.mockReset().mockResolvedValue([
    { id: 1, name: 'Анна', color: '#8A3B5C' },
    { id: 2, name: 'Максим', color: '#2B5F8A' },
  ]);
  loadSavings.mockReset().mockResolvedValue({ balance_cents: 345000, updated_at: '' });
  server = [
    // В Минске уже 30 декабря.
    deposit(4, { created_at: '2026-12-29T21:30:00Z', amount_cents: 50000 }),
    deposit(3, { author_id: 2, note: 'С премии', created_at: '2026-12-29T10:00:00Z' }),
    deposit(2, { author_id: 2, created_at: '2025-11-05T10:00:00Z' }),
  ];
  load
    .mockReset()
    .mockImplementation(async ({ offset = 0, limit = 50 } = {}) =>
      server.slice(offset, offset + limit),
    );
});

afterEach(() => {
  jest.useRealTimers();
});

const show = () => renderScreen(<SavingsDepositsScreen />);
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const labels = (container: TestInstance) =>
  byRole(container, 'button').map((node) => node.props.accessibilityLabel);
const retry = (container: TestInstance) =>
  press(byRole(container, 'button').find((node) => node.props.accessibilityLabel === 'Повторить')!);
const offsets = () => load.mock.calls.map(([page]) => page?.offset);
/** Расстояние до конца считает сам FlatList, в тестах размеров нет. */
async function scrollToEnd() {
  await act(async () => mockScroll.onEndReached?.({ distanceFromEnd: 0 }));
  await wait(0);
}
const pull = async () => {
  await act(async () => void mockScroll.onRefresh());
  await wait(0);
};

test('свои «Вы», чужие по имени, даты по Минску, строки нажимаются', async () => {
  const { container } = await show();
  for (const text of [
    'Пополнения',
    'Общая копилка',
    SUM,
    'Вы',
    'Сегодня',
    '500,00',
    'Вчера, С премии',
    '5 ноября 2025',
  ]) {
    expect([text, sees(container, text)]).toEqual([text, true]);
  }
  expect(byText(container, 'Максим')).toHaveLength(2);
  expect(byText(container, 'Вы')).toHaveLength(1);
  expect(labels(container)).toEqual([
    'Назад',
    'Вы, Сегодня, 500 рублей',
    'Максим, Вчера, С премии, 100 рублей',
    'Максим, 5 ноября 2025, 100 рублей',
  ]);
  expect(load.mock.calls).toEqual([[{ limit: 100, offset: 0 }, expect.any(AbortSignal)]]);
});

test.each([
  ['список', load],
  ['профиль', loadMe],
  ['профили', loadProfiles],
])('загрузка и ошибка, не готово: %s', async (_name, request) => {
  const slow = deferred<never>();
  request.mockReturnValueOnce(slow.promise);
  const { container } = await show();
  expect(byRole(container, 'progressbar')).toHaveLength(1);
  expect(sees(container, EMPTY) || sees(container, 'Вы')).toBe(false);
  await act(async () => slow.reject(failure));
  await wait(0);
  expect(byText(container, ERROR)).toHaveLength(1);
  expect(byRole(container, 'progressbar')).toHaveLength(0);
  expect(sees(container, SUM)).toBe(true);
  const calls = [load, loadMe, loadProfiles].map((mock) => mock.mock.calls.length);
  await retry(container);
  await wait(0);
  expect(sees(container, ERROR)).toBe(false);
  expect(sees(container, 'Вы')).toBe(true);
  // Повторяется только то, что не загрузилось.
  expect([load, loadMe, loadProfiles].map((mock) => mock.mock.calls.length)).toEqual(
    calls.map((count, index) =>
      [load, loadMe, loadProfiles][index] === (request as unknown) ? count + 1 : count,
    ),
  );
});

test('сумма копилки: скелет, потом без строки; список работает', async () => {
  const slow = deferred<never>();
  loadSavings.mockReturnValueOnce(slow.promise);
  const { container } = await show();
  expect(sees(container, 'Вы')).toBe(true);
  expect(byRole(container, 'progressbar')).toHaveLength(1);
  await act(async () => slow.reject(failure));
  await wait(0);
  expect(byRole(container, 'progressbar')).toHaveLength(0);
  expect(sees(container, ERROR)).toBe(false);
  await pull();
  expect(sees(container, SUM)).toBe(true);
});

test('пусто', async () => {
  server = [];
  const { container } = await show();
  expect(sees(container, EMPTY)).toBe(true);
  expect(byRole(container, 'progressbar')).toHaveLength(0);
});

test('обновление не удалось: прежний список и полоса с повтором', async () => {
  const { container } = await show();
  load.mockRejectedValueOnce(failure);
  await pull();
  expect(byText(container, ERROR)).toHaveLength(1);
  expect(sees(container, 'Вы')).toBe(true);
  await retry(container);
  await wait(0);
  expect(sees(container, ERROR)).toBe(false);
  expect([loadSavings, loadMe, loadProfiles].map((mock) => mock.mock.calls.length)).toEqual([
    2, 2, 2,
  ]);
});

describe('подгрузка', () => {
  beforeEach(() => {
    server = Array.from({ length: 120 }, (_, index) => deposit(200 - index));
  });

  test('следующая страница с перекрытием, дальше запросов нет', async () => {
    const { container } = await show();
    expect(byRole(container, 'progressbar')).toHaveLength(1);
    await scrollToEnd();
    await scrollToEnd();
    expect(offsets()).toEqual([0, 90]);
    expect(byRole(container, 'progressbar')).toHaveLength(0);
  });

  test('пустой список до загрузки сообщает о конце: лишней страницы нет', async () => {
    const slow = deferred<Deposit[]>();
    load.mockReturnValueOnce(slow.promise);
    await show();
    await act(async () => mockScroll.onEndReached?.({ distanceFromEnd: 0 }));
    await act(async () => slow.resolve(server.slice(0, 100)));
    await wait(0);
    expect(offsets()).toEqual([0]);
  });

  test('ошибка: загруженное на месте, сама не повторяется', async () => {
    const { container } = await show();
    load.mockRejectedValueOnce(failure);
    await scrollToEnd();
    await scrollToEnd();
    expect(offsets()).toEqual([0, 90]);
    expect(byText(container, ERROR)).toHaveLength(1);
    expect(byText(container, 'Вы').length).toBeGreaterThan(0);
    await retry(container);
    await wait(0);
    expect(offsets()).toEqual([0, 90, 90]);
    expect(sees(container, ERROR)).toBe(false);
  });

  test('последнюю загруженную отменили: страницы перечитаны один раз', async () => {
    const { container } = await show();
    server.splice(80, 20);
    await scrollToEnd();
    await wait(0);
    expect(offsets()).toEqual([0, 90, 0, 90]);
    expect(sees(container, ERROR)).toBe(false);
  });
});
