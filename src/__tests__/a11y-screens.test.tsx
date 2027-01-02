import type { ReactNode } from 'react';
import type { TestInstance } from 'test-renderer';

import { getMe } from '@/api/auth';
import { sendMoneyOperation } from '@/api/money';
import { getSavings } from '@/api/savings';
import { deleteTransaction } from '@/api/transactions';
import { resetMoneyState } from '@/api/useMoneyMutation';
import OperationsScreen from '@/app/(tabs)/operations';
import ReportScreen from '@/app/(tabs)/report';
import DepositScreen from '@/app/deposit';
import OpeningBalanceScreen from '@/app/opening-balance';
import NewOperationScreen from '@/app/operation/new';
import { DepositsLayer } from '@/components/deposit/DepositsLayer';
import { DayHeader } from '@/components/operations/DayHeader';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { SnackbarProvider, useSnackbar } from '@/components/ui/Snackbar';
import { announce } from '@/lib/announce';
import { OperationFiltersProvider } from '@/lib/operationFilters';
import { PeriodProvider } from '@/lib/period';
import { useFocusEffectMock as mockFocusEffect } from '@/test-utils/focus';
import { byRole, byText, press } from '@/test-utils/render';
import { renderScreen, wait } from '@/test-utils/screen';

jest.mock('@/lib/announce', () => ({ AFTER_CLOSE_MS: 400, announce: jest.fn() }));
let mockParams: Record<string, string>;
const mockNavigation = { setOptions: jest.fn() };
jest.mock('expo-router', () => ({
  router: {
    canGoBack: () => true,
    back: jest.fn(),
    replace: jest.fn(),
    navigate: jest.fn(),
    dismissTo: jest.fn(),
    setParams: jest.fn(),
  },
  useLocalSearchParams: () => mockParams,
  useNavigation: () => mockNavigation,
  usePreventRemove: jest.fn(),
  useIsFocused: () => true,
  useFocusEffect: (effect: () => void) => mockFocusEffect(effect),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'bbbbbbbb-0000-4000-8000-000000000001' }));
const mockStored = new Map<string, string>();
jest.mock('@/lib/storage', () => ({
  getItem: async (key: string) => ({ ok: true, value: mockStored.get(key) ?? null }),
  setItem: async (key: string, value: string) => Boolean(mockStored.set(key, value)),
  removeItem: async (key: string) => mockStored.delete(key) || true,
}));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('@/api/auth', () => ({ getMe: jest.fn() }));
jest.mock('@/api/invalidate', () => ({ invalidateAfter: async () => {} }));
jest.mock('@/api/money', () => ({ sendMoneyOperation: jest.fn() }));
jest.mock('@/api/savings', () => ({ getSavings: jest.fn() }));
jest.mock('@/api/goals', () => ({
  getGoals: async () => [
    { id: 3, name: 'Отпуск', current_cents: 5000, target_cents: 10000, status: 'active' },
  ],
}));
jest.mock('@/api/categories', () => ({
  getCategories: async () => [{ id: 1, name: 'Продукты', type: 'expense', icon: null, color: null }],
}));
jest.mock('@/api/profiles', () => ({
  getProfiles: async () => [
    { id: 1, name: 'Анна', color: '#8A3B5C' },
    { id: 2, name: 'Максим', color: '#2B5F8A' },
  ],
}));
jest.mock('@/api/transactions', () => ({
  deleteTransaction: jest.fn(),
  getTransactions: async () => [
    {
      id: 7,
      amount_cents: 4270,
      type: 'expense',
      category_id: 1,
      date: '2026-12-30',
      note: 'Евроопт',
      author_id: 1,
      source: 'manual',
      created_at: '',
    },
    {
      id: 6,
      amount_cents: 1000,
      type: 'expense',
      category_id: 1,
      date: '2026-12-30',
      note: 'Рынок',
      author_id: 2,
      source: 'manual',
      created_at: '',
    },
  ],
}));
jest.mock('@/api/reports', () => ({
  getSummary: async () => ({
    income_cents: 10000,
    expense_cents: 5270,
    balance_cents: 4730,
    by_category: [{ category_id: 1, name: 'Продукты', type: 'expense', amount_cents: 5270 }],
  }),
}));

const said = jest.mocked(announce);
const sendMoney = jest.mocked(sendMoneyOperation);

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  resetMoneyState();
  mockStored.clear();
  mockParams = {};
  said.mockClear();
  jest.mocked(getMe).mockResolvedValue({ id: 1, name: 'Анна', balance_cents: 10000 } as never);
  jest.mocked(getSavings).mockResolvedValue({ balance_cents: 2000, updated_at: '' });
  jest.mocked(deleteTransaction).mockResolvedValue(undefined);
  sendMoney.mockReset().mockResolvedValue({ id: 5, amount_cents: 1250, category_id: 1 });
});

afterEach(() => {
  jest.useRealTimers();
});

const show = async (screen: ReactNode) => {
  const view = await renderScreen(
    <SnackbarProvider>
      <PeriodProvider>
        <OperationFiltersProvider>{screen}</OperationFiltersProvider>
      </PeriodProvider>
    </SnackbarProvider>,
  );
  await wait(0);
  return view.container;
};

const nameOf = ({ props }: TestInstance): string | undefined =>
  props.accessibilityLabel ?? props['aria-label'];
const pressable = (container: TestInstance) =>
  container.queryAll(({ props }) => 'onClick' in props && !props['aria-hidden']);
/** Без подписи кнопку называет её текст. */
const textOf = (node: TestInstance | string): string =>
  typeof node === 'string' ? node : node.children.map(textOf).join('');
const nameless = (container: TestInstance) =>
  pressable(container).filter((node) => !(nameOf(node) ?? textOf(node)).trim());
const spoken = (container: TestInstance, label: string) =>
  container.queryAll((node) => nameOf(node) === label).length > 0;
const headings = (container: TestInstance) =>
  byRole(container, 'header').map((node) => nameOf(node) ?? node.children.join(''));
const tap = async (container: TestInstance, ...starts: string[]) => {
  for (const start of starts) {
    await press(pressable(container).findLast((node) => nameOf(node)?.startsWith(start))!);
    await wait(0);
  }
};

describe('нет кнопок без имени, у экрана есть заголовок', () => {
  test.each<[string, ReactNode, string[], string]>([
    ['запись, выбор категории', <NewOperationScreen key="1" />, ['Все'], 'Категория'],
    ['запись, выбор даты', <NewOperationScreen key="2" />, ['Сегодня'], 'Когда'],
    ['запись, источник', <NewOperationScreen key="3" />, ['Мой баланс'], 'Откуда списать'],
    ['пополнение', <DepositScreen key="4" />, [], 'Пополнить'],
    ['остаток', <OpeningBalanceScreen key="5" />, [], 'Начальный остаток'],
    ['операции', <OperationsScreen key="6" />, [], 'Операции'],
    ['удаление', <OperationsScreen key="7" />, ['Продукты, Рынок'], 'Продукты'],
    ['отчёт', <ReportScreen key="8" />, [], 'Отчёт'],
  ])('%s', async (_name, screen, path, heading) => {
    const container = await show(screen);
    await tap(container, ...path);
    expect(pressable(container).length).toBeGreaterThan(3);
    expect(nameless(container)).toHaveLength(0);
    expect(headings(container)).toContain(heading);
  });
});

test('набранная сумма звучит один раз, после паузы 500 мс', async () => {
  const container = await show(<NewOperationScreen />);
  await tap(container, '1', '2');
  await wait(499);
  await tap(container, 'Запятая', '5');
  await wait(499);
  expect(said).not.toHaveBeenCalled();
  await wait(1);
  expect(said.mock.calls).toEqual([['12 рублей 50 копеек']]);
});

test('форму закрыли до паузы: сумма не звучит', async () => {
  const view = await renderScreen(
    <SnackbarProvider>
      <OpeningBalanceScreen />
    </SnackbarProvider>,
  );
  await tap(view.container, '5');
  await view.rerender(null);
  await wait(1000);
  expect(said).not.toHaveBeenCalled();
});

test('нехватка в копилке: суммы словами в тексте и на кнопке', async () => {
  mockParams = { source: 'savings' };
  const container = await show(<NewOperationScreen />);
  await tap(container, '3', '0');
  const [alert] = byRole(container, 'alert');
  expect(byText(alert, 'Не хватает 10,00')).toHaveLength(1);
  expect(spoken(alert, 'Не хватает 10 рублей')).toBe(true);
  expect(spoken(alert, 'Взять 20 рублей')).toBe(true);
});

test('остаток: окно и кнопка словами, об успехе сказано один раз', async () => {
  const container = await show(<OpeningBalanceScreen />);
  await tap(container, '5');
  await wait(500);
  said.mockClear();
  await tap(container, 'Внести остаток');
  expect(headings(container)).toContain('Внести 5 рублей?');
  expect(byText(container, 'Внести 5,00\u00A0BYN?')).toHaveLength(1);
  await tap(container, 'Внести 5 рублей');
  await wait(0);
  expect(said.mock.calls).toEqual([['Остаток внесён', 400]]);
});

test('остаток не записан: об успехе ни слова', async () => {
  const container = await show(<OpeningBalanceScreen />);
  await tap(container, '5');
  await wait(500);
  said.mockClear();
  sendMoney.mockRejectedValueOnce(new Error('отказ'));
  await tap(container, 'Внести остаток', 'Внести 5 рублей');
  await wait(0);
  expect(said).not.toHaveBeenCalled();
});

test('своя операция: пояснение словами, удаление звучит один раз', async () => {
  const container = await show(<OperationsScreen />);
  await tap(container, 'Продукты, Евроопт');
  expect(
    spoken(
      container,
      '42 рубля 70 копеек вернутся на ваш баланс. Изменить операцию нельзя: удалите её и запишите новую.',
    ),
  ).toBe(true);
  await tap(container, 'Удалить операцию');
  await wait(0);
  expect(said.mock.calls).toEqual([['Операция удалена', 400]]);
});

test('чужая операция: сумма в окне словами', async () => {
  const container = await show(<OperationsScreen />);
  await tap(container, 'Продукты, Рынок', 'Удалить операцию');
  expect(
    spoken(
      container,
      'Продукты, 10 рублей. Деньги вернутся на баланс Максима. Восстановить операцию нельзя.',
    ),
  ).toBe(true);
});

test('итог дня и подпись накоплений словами, видимый текст прежний', async () => {
  const container = await show(
    <>
      <DayHeader label="Сегодня" totalCents={-5270} first />
      <DepositsLayer tone="goal" name="Отпуск" caption="Накоплено 50,00" />
    </>,
  );
  expect(byText(container, '−52,70')).toHaveLength(1);
  expect(spoken(container, 'минус 52 рубля 70 копеек')).toBe(true);
  expect(byText(container, 'Накоплено 50,00')).toHaveLength(1);
  expect(spoken(container, 'Накоплено 50 рублей')).toBe(true);
  expect(headings(container)).toEqual(['Сегодня', 'Пополнения', 'Отпуск']);
});

function Recorded() {
  const { show: notify } = useSnackbar();
  return (
    <ConfirmDialog
      visible
      title="Вопрос"
      message="Без суммы"
      confirmLabel="Да"
      confirmVariant="primary"
      cancelLabel="Нет"
      onConfirm={() => notify({ tone: 'success', message: 'Записано: Продукты, 12,50' })}
      onCancel={() => {}}
    />
  );
}

test('сообщение о записи: сумма словами внутри live-области, отдельно не объявляется', async () => {
  const container = await show(<Recorded />);
  await tap(container, 'Да');
  const [status] = byRole(container, 'status').filter((node) => node.props['aria-live']);
  expect(byText(status, 'Записано: Продукты, 12,50')).toHaveLength(1);
  expect(spoken(status, 'Записано: Продукты, 12 рублей 50 копеек')).toBe(true);
  expect(said).not.toHaveBeenCalled();
});

test('текст без суммы остаётся обычным текстом', async () => {
  const container = await show(<ErrorBanner message="Не удалось загрузить" />);
  expect(nameOf(byText(container, 'Не удалось загрузить')[0])).toBeUndefined();
});
