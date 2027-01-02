// Настоящие маршруты и навигатор: проверяется, что и поверх чего открывается.
import { router, useNavigation } from 'expo-router';
import { ExpoRoot } from 'expo-router/build/ExpoRoot';
import { requireContextWithOverrides } from 'expo-router/build/testing-library/context-stubs';
import { act, useEffect } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { NoResponseError } from '@/api/client';
import { queryClient } from '@/api/queryClient';
import { useSession } from '@/api/session';
import ReportScreen from '@/app/(tabs)/report';
import ClosedGoalsScreen from '@/app/goals/closed';
import { useSnackbar } from '@/components/ui/Snackbar';
import { clearCreatedCategory } from '@/lib/createdCategory';
import { getItem } from '@/lib/storage';
import { pendingOperationKey, STORAGE_KEYS } from '@/lib/storageKeys';
import { byRole, flatStyle, press } from '@/test-utils/render';

jest.mock('@/lib/storage', () => ({
  getItem: jest.fn(),
  setItem: async () => true,
  removeItem: async () => true,
}));
/** Без ответа экраны остаются в загрузке: здесь почти нигде данные не нужны. */
type Options = { query?: { from?: string } };
const mockRequest = jest.fn<Promise<unknown>, [method: string, path: string, options?: Options]>();
jest.mock('@/api/client', () => ({
  ...jest.requireActual('@/api/client'),
  request: (method: string, path: string, options?: Options) => mockRequest(method, path, options),
}));
jest.mock('@/lib/createdCategory', () => {
  const actual = jest.requireActual('@/lib/createdCategory');
  return { ...actual, clearCreatedCategory: jest.fn(actual.clearCreatedCategory) };
});
const mockTokenChanges = new Set<() => void>();
jest.mock('@/lib/storageChange', () => ({
  onStorageChange: (_key: string, listener: () => void) => {
    mockTokenChanges.add(listener);
    return () => mockTokenChanges.delete(listener);
  },
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'aaaaaaaa-0000-4000-8000-000000000001' }));
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));

const onSession = jest.fn<void, [ReturnType<typeof useSession>]>();

const onSnackbar = jest.fn<void, [ReturnType<typeof useSnackbar>]>();

/** Сеанс и сообщения берутся с этого экрана. */
function ClosedGoals() {
  onSession(useSession());
  onSnackbar(useSnackbar());
  return <ClosedGoalsScreen />;
}

const onReportPress = jest.fn<void, [{ preventDefault: () => void }]>();
const onState = jest.fn();

/** Раздел, который сам решает, что делать при нажатии на его вкладку. */
function Report() {
  const navigation = useNavigation();
  useEffect(() => {
    const unsubscribe = [
      // Тип общий для всех навигаторов, tabPress знает только меню.
      navigation.addListener('tabPress' as never, onReportPress as never),
      navigation.addListener('state', onState),
    ];
    return () => unsubscribe.forEach((stop) => stop());
  }, [navigation]);
  return <ReportScreen />;
}

const context = requireContextWithOverrides('src/app', {
  'goals/closed': ClosedGoals,
  '(tabs)/report': Report,
});

/** Заголовки «Главной» и «Накоплений». */
const HOME = ['Мой баланс, BYN', 'Последние операции'];
const SAVINGS = ['Общая копилка, BYN', 'Цели'];
const MENU = ['Главная', 'Операции', 'Накопления', 'Отчёт'];
const SLIDE_UP = 'slide_from_bottom';
const SLIDE_SIDE = 'slide_from_right';

/** Запас для нагруженной машины: сами проверки занимают секунды. */
jest.setTimeout(90_000);
// Все экраны загружаются один раз, и это не должно идти в счёт первого теста.
beforeAll(() => context.keys().forEach((key) => context(key)), 300_000);

let root: ReturnType<typeof createRoot>;
let token: string | null;

beforeEach(() => {
  token = 'token-1';
  onReportPress.mockReset();
  mockRequest.mockReset().mockReturnValue(new Promise(() => {}));
  jest.mocked(getItem).mockImplementation(async () => ({ ok: true, value: token }));
});

async function open(location: string) {
  root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
  await act(async () => root.render(<ExpoRoot context={context} location={location} />));
}

/** Ответы доходят до экранов через таймер. */
const settled = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));

afterEach(async () => {
  await act(async () => root.unmount());
  queryClient.clear();
});

const hidden = (node: TestInstance | null): boolean =>
  node !== null &&
  (node.props.activityState === 0 || node.props['aria-hidden'] === true || hidden(node.parent));
const visible = (role: string) => byRole(root.container, role).filter((node) => !hidden(node));
const title = () => visible('header').map((node) => node.children.join(''));
/** Нижнее меню; такая же роль у переключателя «Расход / Доход». */
const menu = () =>
  visible('tab').filter(({ props }) => MENU.includes(props.accessibilityLabel as string));
const activeTab = () =>
  menu()
    .filter((node) => node.props.accessibilityState.selected)
    .map((node) => node.props.accessibilityLabel);
const find = (role: string, label: string) => {
  const node = visible(role).find((item) => item.props.accessibilityLabel === label);
  if (!node) throw new Error(`Нет элемента «${label}»`);
  return node;
};
const goBack = () => act(async () => router.back());
/** Вложенные экраны, открытые поверх разделов. */
const nested = () =>
  root.container.queryAll((node) => [SLIDE_UP, SLIDE_SIDE].includes(node.props.stackAnimation));

test.each([
  ['/', 'Главная', HOME],
  ['/operations', 'Операции', ['Операции']],
  ['/savings', 'Накопления', SAVINGS],
  ['/report', 'Отчёт', ['Отчёт']],
])('раздел %s: пункт меню «%s» и заголовок «%s»', async (path, tab, heading) => {
  await open(path);
  expect(title()).toEqual(heading);
  expect(activeTab()).toEqual([tab]);
});

test.each([
  // Вместо заголовка у неё переключатель.
  ['/operation/new', null, SLIDE_UP],
  ['/operation/new?source=savings', 'Из копилки', SLIDE_UP],
  ['/deposit', 'Пополнить', SLIDE_UP],
  ['/opening-balance', ['Начальный остаток', 'Сколько у вас уже есть'], SLIDE_UP],
  ['/savings/deposits', ['Пополнения', 'Общая копилка'], SLIDE_SIDE],
  ['/goals/new', 'Новая цель', SLIDE_UP],
  ['/goals/closed', 'Закрытые цели', SLIDE_SIDE],
  // Вместо заголовка название цели, а она ещё грузится: пока виден только заголовок блока.
  ['/goals/1', 'Пополнения', SLIDE_SIDE],
  ['/goals/1/edit', 'Изменить цель', SLIDE_UP],
  ['/goals/1/deposits', 'Пополнения', SLIDE_SIDE],
  ['/profile', 'Профиль', SLIDE_SIDE],
  ['/categories', 'Категории', SLIDE_SIDE],
  ['/categories/new', 'Новая категория', SLIDE_UP],
  ['/categories/1', 'Изменить категорию', SLIDE_UP],
  ['/categories/presets', 'Категории', SLIDE_UP],
])('%s по прямой ссылке: меню нет, кнопка ведёт на «Главную»', async (path, name, animation) => {
  await open(path);
  expect(title()).toEqual([name ?? []].flat());
  expect(menu()).toHaveLength(0);
  expect(nested().map((node) => node.props.stackAnimation)).toEqual([animation]);
  // «Главная» уже лежит под экраном: на Android туда ведёт и системная кнопка.
  expect(router.canGoBack()).toBe(true);

  await press(find('button', animation === SLIDE_UP ? 'Закрыть' : 'Назад'));
  expect(title()).toEqual(HOME);
});

test.each(['/abc', '/goals/1/abc'])('неизвестный %s ведёт на «Главную»', async (path) => {
  await open(path);
  expect(title()).toEqual(HOME);
  expect(activeTab()).toEqual(['Главная']);
});

test('«Назад» идёт по разделам в порядке посещения', async () => {
  await open('/');
  await press(find('tab', 'Операции'));
  await press(find('tab', 'Отчёт'));
  expect(activeTab()).toEqual(['Отчёт']);
  await goBack();
  expect(title()).toEqual(['Операции']);
  await goBack();
  expect(title()).toEqual(HOME);
});

test('нажатие на открытую вкладку не меняет историю', async () => {
  await open('/');
  await press(find('tab', 'Отчёт'));
  onState.mockClear();
  await press(find('tab', 'Отчёт'));
  expect(onReportPress).toHaveBeenCalledTimes(1);
  expect(onState).not.toHaveBeenCalled();
  await goBack();
  expect(title()).toEqual(HOME);
});

test('раздел может отменить переход по нажатию на вкладку', async () => {
  await open('/report');
  await press(find('tab', 'Главная'));
  onReportPress.mockImplementation((event) => event.preventDefault());
  await press(find('tab', 'Отчёт'));
  expect(activeTab()).toEqual(['Главная']);

  onReportPress.mockReset();
  await press(find('tab', 'Отчёт'));
  expect(activeTab()).toEqual(['Отчёт']);
});

test('«+» открывает запись поверх раздела, двойное нажатие второго экрана не даёт', async () => {
  await open('/');
  await press(find('tab', 'Накопления'));
  const add = find('button', 'Записать операцию');
  await act(async () => {
    add.props.onClick({ nativeEvent: {} });
    add.props.onClick({ nativeEvent: {} });
  });
  expect(find('button', 'Введите сумму')).toBeDefined();
  expect(nested()).toHaveLength(1);

  await press(find('button', 'Закрыть'));
  expect(title()).toEqual(SAVINGS);
  expect(activeTab()).toEqual(['Накопления']);
});

test('запись расхода: пока идёт отправка, «Назад» не закрывает экран, после успеха он закрыт', async () => {
  let finish = (_result: unknown) => {};
  mockRequest.mockImplementation((method, path) => {
    if (method === 'POST') return new Promise((resolve) => (finish = resolve));
    if (path === '/auth/me') {
      return Promise.resolve({ id: 1, name: 'Анна', balance_cents: 100, salary_dates: [] });
    }
    if (path === '/categories') return Promise.resolve([{ id: 1, name: 'Кафе', type: 'expense' }]);
    return Promise.resolve([]);
  });
  await open('/operations');
  await press(find('button', 'Записать операцию'));
  await press(find('button', '5'));
  await press(find('button', 'Кафе'));
  await press(find('button', 'Записать расход'));

  await goBack();
  expect(nested()).toHaveLength(1);
  await act(async () => finish({ id: 5 }));
  expect(nested()).toHaveLength(0);
  expect(title()).toEqual(['Операции', 'Здесь появятся расходы и доходы']);
});

test('нет ответа: «Назад» спрашивает, «Открыть операции» показывает операцию прошлого месяца', async () => {
  const spent = { id: 5, amount_cents: 500, type: 'expense', category_id: 1, author_id: 1 };
  const old = { ...spent, date: '2025-03-20', source: 'manual', note: '', created_at: '' };
  const from: string[] = [];
  mockRequest.mockImplementation((method, path, options) => {
    if (method === 'POST') return Promise.reject(new NoResponseError('network', null));
    if (path === '/auth/me') {
      return Promise.resolve({ id: 1, name: 'Анна', balance_cents: 100, salary_dates: [] });
    }
    if (path === '/categories') return Promise.resolve([{ id: 1, name: 'Кафе', type: 'expense' }]);
    if (!options?.query?.from) return new Promise(() => {});
    from.push(options.query.from);
    return Promise.resolve(options.query.from === '2025-03-01' ? [old] : []);
  });
  const pending = {
    kind: 'transaction',
    key: 'aaaaaaaa-0000-4000-8000-000000000001',
    profileId: 1,
    createdAt: Date.now(),
    body: { amount_cents: 500, type: 'expense', category_id: 1, date: '2025-03-20' },
  };
  jest.mocked(getItem).mockImplementation(async (key) => ({
    ok: true,
    value: key === STORAGE_KEYS.token ? token : JSON.stringify(pending),
  }));
  const asks = () =>
    byRole(root.container, 'header').some((node) =>
      node.children.includes('Расход мог записаться'),
    );

  // Форму с прерванной операцией открывает сам запуск.
  await open('/');
  await settled();
  expect(nested()).toHaveLength(1);
  expect(find('button', 'Повторить')).toBeDefined();
  await goBack();
  expect(asks()).toBe(true);
  expect(nested()).toHaveLength(1);
  // Ещё одно «Назад» закрывает только окно.
  await goBack();
  expect(asks()).toBe(false);
  expect(nested()).toHaveLength(1);

  await press(find('button', 'Закрыть'));
  expect(asks()).toBe(true);
  await press(
    byRole(root.container, 'button').findLast(
      (node) => node.props.accessibilityLabel === 'Открыть операции',
    )!,
  );
  expect(nested()).toHaveLength(0);
  expect(title()).toEqual(['Операции', '20 марта 2025']);
  expect(from.at(-1)).toBe('2025-03-01');
  expect(find('button', 'Кафе, минус 5 рублей')).toBeDefined();
  expect(mockRequest.mock.calls.filter(([method]) => method === 'POST')).toHaveLength(0);
});

test('повторный вход после конца сеанса открывает прерванную операцию', async () => {
  const me = { id: 1, name: 'Анна', color: '#8A3B5C', balance_cents: 100, salary_dates: [] };
  const spend = { amount_cents: 500, category_id: 1, date: '2026-12-29' };
  const key = 'aaaaaaaa-0000-4000-8000-000000000001';
  const pending = { kind: 'savingsSpend', key, profileId: 1, createdAt: Date.now(), body: spend };
  jest.mocked(getItem).mockImplementation(async (place) => {
    if (place === STORAGE_KEYS.token) return { ok: true, value: token };
    return { ok: true, value: place === pendingOperationKey(1) ? JSON.stringify(pending) : null };
  });
  await open('/goals/closed');
  const session = onSession.mock.lastCall![0];
  await act(async () => session.signOut());
  expect(title()).toEqual(['Вход']);
  await act(async () => session.signIn('token-2', me as never));
  await settled();
  expect(nested()).toHaveLength(1);
  expect(title()).toEqual(['Из копилки']);
  expect(find('button', 'Повторить')).toBeDefined();
  expect(mockRequest.mock.calls.filter(([method]) => method === 'POST')).toHaveLength(0);
});

describe('вход', () => {
  test.each(['/', '/operations', '/profile', '/goals/1', '/abc', '/login'])(
    'без сеанса %s ведёт на вход, назад идти некуда',
    async (path) => {
      token = null;
      await open(path);
      expect(title()).toEqual(['Вход']);
      expect(visible('tab')).toHaveLength(0);
      expect(router.canGoBack()).toBe(false);
    },
  );

  test('в другой вкладке вошли заново: открытое закрыто, дальше «Главная» нового сеанса', async () => {
    await open('/');
    await act(async () => router.push('/goals/closed'));
    token = 'token-2';
    await act(async () => mockTokenChanges.forEach((listener) => listener()));
    await settled();
    expect(title()).toEqual(HOME);
    expect(nested()).toHaveLength(0);
    expect(router.canGoBack()).toBe(false);
  });

  test('выход с вложенного экрана закрывает всё, что было открыто', async () => {
    await open('/');
    await press(find('tab', 'Отчёт'));
    await act(async () => router.push('/goals/closed'));
    await act(async () => onSession.mock.lastCall?.[0].signOut());
    expect(title()).toEqual(['Вход']);
    expect(router.canGoBack()).toBe(false);
    expect(nested()).toHaveLength(0);
  });

  test('с сеансом вход недоступен', async () => {
    await open('/login');
    expect(title()).toEqual(HOME);
  });
});

test('выход убирает сообщение вместе с его кнопкой и забывает новую категорию', async () => {
  await open('/goals/closed');
  const message = () => root.container.queryAll((node) => node.props.testID === 'snackbar')[0];
  await act(async () =>
    onSnackbar.mock.lastCall?.[0].show({ message: 'Записано', tone: 'success' }),
  );
  expect(message()).toBeDefined();
  jest.mocked(clearCreatedCategory).mockClear();
  await act(async () => void onSession.mock.lastCall?.[0].signOut());
  expect(clearCreatedCategory).toHaveBeenCalledTimes(1);
  // Уходит с анимацией, но нажать на него уже нельзя.
  const shown = message();
  expect(shown === undefined || flatStyle(shown).pointerEvents === 'none').toBe(true);
});
