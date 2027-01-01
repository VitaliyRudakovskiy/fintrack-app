import { router } from 'expo-router';
import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { getCategories } from '@/api/categories';
import { queryKeys } from '@/api/keys';
import { STALE_TIME_MS } from '@/api/queryClient';
import { getSummary, type Summary } from '@/api/reports';
import { SLOW_AFTER_MS, trackRequest } from '@/api/slowRequests';
import ReportScreen from '@/app/(tabs)/report';
import { OperationFiltersProvider, useOperationFilters } from '@/lib/operationFilters';
import { returnToScreen, useFocusEffectMock as mockFocusEffect } from '@/test-utils/focus';
import { byRole, byText, flatStyle, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

let mockPeriod = { from: '2026-12-01', to: '2026-12-31', label: 'Декабрь' };
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn() },
  useFocusEffect: (effect: () => void) => mockFocusEffect(effect),
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbarOffset: jest.fn() }));
jest.mock('@/lib/period', () => ({ usePeriod: () => mockPeriod }));
jest.mock('@/api/categories', () => ({ getCategories: jest.fn() }));
jest.mock('@/api/reports', () => ({ getSummary: jest.fn() }));

const load = jest.mocked(getSummary);
const loadCategories = jest.mocked(getCategories);
const summary = (income_cents: number, expense_cents: number) =>
  ({
    income_cents,
    expense_cents,
    balance_cents: income_cents - expense_cents,
    by_category: [] as Summary['by_category'],
  }) as Summary;

const ERROR = 'Не удалось загрузить';
const TOTAL = '2\u00A0868,85';

beforeEach(() => {
  jest.useFakeTimers();
  mockPeriod = { from: '2026-12-01', to: '2026-12-31', label: 'Декабрь' };
  load.mockReset().mockResolvedValue(summary(475000, 188115));
  loadCategories.mockReset().mockResolvedValue([]);
});

afterEach(() => {
  jest.useRealTimers();
});

let filters: ReturnType<typeof useOperationFilters>;
const see = (next: typeof filters) => {
  filters = next;
};
function Probe() {
  see(useOperationFilters());
  return null;
}
const screen = () => (
  <OperationFiltersProvider>
    <Probe />
    <ReportScreen />
  </OperationFiltersProvider>
);
const show = () => renderScreen(screen());
const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const retry = (container: TestInstance) =>
  press(byRole(container, 'button').find((node) => node.props.accessibilityLabel === 'Повторить')!);

test.each([
  ['expense', 0, 'Кафе'],
  ['income', 1, 'Зарплата'],
] as const)('категория открывает свои операции, %s', async (type, tab, name) => {
  jest.mocked(router.navigate).mockClear();
  load.mockResolvedValue({
    ...summary(300, 200),
    by_category: [
      { category_id: 2, name: 'Кафе', type: 'expense', amount_cents: 200 },
      { category_id: 4, name: 'Зарплата', type: 'income', amount_cents: 300 },
    ] as Summary['by_category'],
  });
  const { container, client } = await show();
  await act(async () => filters.setFilters({ type: null, categoryId: 9, authorId: 2 }));
  client.setQueryData(queryKeys.transactions.all, []);
  await press(byRole(container, 'tab')[tab]);
  const row = byRole(container, 'button').find((node) =>
    String(node.props.accessibilityLabel).startsWith(name),
  )!;
  await act(async () => {
    row.props.onClick({ nativeEvent: {} });
    row.props.onClick({ nativeEvent: {} });
  });
  expect(filters.filters).toEqual({
    type,
    categoryId: type === 'expense' ? 2 : 4,
    authorId: null,
  });
  expect(client.getQueryState(queryKeys.transactions.all)?.isInvalidated).toBe(true);
  expect(jest.mocked(router.navigate).mock.calls).toEqual([['/operations']]);

  await returnToScreen();
  await press(row);
  expect(router.navigate).toHaveBeenCalledTimes(2);
});

test('итог, полосы и пояснение за выбранный период', async () => {
  const { container } = await show();
  for (const text of [
    'Отчёт',
    'Доходы минус расходы, вместе',
    TOTAL,
    'Доходы',
    '4\u00A0750,00',
    'Расходы',
    '1\u00A0881,15',
    'Траты из копилки учтены, пополнения и закрытые цели нет.',
  ]) {
    expect([text, sees(container, text)]).toEqual([text, true]);
  }
  expect(load.mock.calls[0].slice(0, 2)).toEqual(['2026-12-01', '2026-12-31']);
});

test('длины полос по измеренным размерам, до них строк не видно', async () => {
  const { container } = await show();
  const row = (label: string) =>
    container.queryAll((node) => String(node.props['aria-label']).startsWith(`${label},`))[0];
  const bar = (label: string) => row(label).children[0] as TestInstance;
  const layout = (node: TestInstance, width: number) =>
    act(async () => node.props.onLayout({ nativeEvent: { layout: { width } } }));
  expect(row('Доходы').props['aria-label']).toBe('Доходы, 4750 рублей');
  expect(flatStyle(row('Доходы')).opacity).toBe(0);

  await layout(row('Доходы').parent as TestInstance, 350);
  await layout(bar('Доходы').children[0] as TestInstance, 57);
  await layout(bar('Расходы').children[0] as TestInstance, 63);
  await layout(row('Доходы').children[1] as TestInstance, 72);
  expect(flatStyle(row('Доходы')).opacity).toBe(0);
  await layout(row('Расходы').children[1] as TestInstance, 90);

  expect(flatStyle(row('Доходы')).opacity).toBeUndefined();
  expect(flatStyle(bar('Доходы')).width).toBe(249);
  expect(flatStyle(bar('Расходы')).width).toBeCloseTo((249 * 188115) / 475000);
});

test('пустой период: нули, а не пустой экран', async () => {
  load.mockResolvedValue(summary(0, 0));
  const { container } = await show();
  // Итог нарисован дважды: сам и его измеритель.
  expect(byText(container, '0,00')).toHaveLength(4);
  expect(sees(container, ERROR)).toBe(false);
});

test('отрицательный итог', async () => {
  load.mockResolvedValue(summary(10000, 25050));
  const { container } = await show();
  expect(sees(container, '−150,50')).toBe(true);
});

test('загрузка, в том числе при смене периода: чужих цифр нет', async () => {
  const { container, rerender } = await show();
  const slow = deferred<Summary>();
  load.mockReturnValue(slow.promise);
  mockPeriod = { from: '2026-11-01', to: '2026-11-30', label: 'Ноябрь' };
  await rerender(screen());
  expect(sees(container, TOTAL)).toBe(false);
  expect(byRole(container, 'progressbar')).toHaveLength(4);
  await act(async () => slow.resolve(summary(100, 0)));
  await wait(0);
  expect(byRole(container, 'progressbar')).toHaveLength(0);
});

test('ошибка без данных, затем при обновлении: цифры остаются', async () => {
  load.mockRejectedValueOnce(new Error('нет сети'));
  const { container, client } = await show();
  expect(sees(container, ERROR)).toBe(true);
  await retry(container);
  await wait(0);
  expect(sees(container, ERROR)).toBe(false);

  load.mockRejectedValueOnce(new Error('нет сети'));
  await act(async () => client.refetchQueries());
  await wait(0);
  expect(sees(container, ERROR) && sees(container, TOTAL)).toBe(true);
});

test('вид категорий сохраняется при смене периода и после ошибки', async () => {
  const { container, rerender } = await show();
  await press(byRole(container, 'tab')[1]);
  expect(sees(container, 'За этот период доходов нет')).toBe(true);
  load.mockRejectedValueOnce(new Error('нет сети'));
  mockPeriod = { from: '2026-11-01', to: '2026-11-30', label: 'Ноябрь' };
  await rerender(screen());
  await wait(0);
  expect(byRole(container, 'tab')).toHaveLength(0);
  await retry(container);
  await wait(0);
  expect(sees(container, 'За этот период доходов нет')).toBe(true);
});

test('возврат на экран перечитывает только устаревшее', async () => {
  await show();
  const loads = [load, loadCategories];
  await wait(STALE_TIME_MS - 1000);
  await returnToScreen();
  for (const request of loads) expect(request).toHaveBeenCalledTimes(1);
  await wait(1000);
  await returnToScreen();
  for (const request of loads) expect(request).toHaveBeenCalledTimes(2);
});

test('первый ответ задерживается: одно сообщение, при обновлении его нет', async () => {
  const done = trackRequest();
  const slow = deferred<never>();
  load.mockReturnValueOnce(slow.promise);
  const { container } = await show();
  await wait(SLOW_AFTER_MS);
  expect(byText(container, 'Сервер запускается, это займёт до минуты')).toHaveLength(1);
  await act(async () => slow.reject(new Error('нет сети')));
  await wait(1);
  expect(byText(container, 'Сервер запускается, это займёт до минуты')).toHaveLength(0);
  // Сама область остаётся: новую диктор не объявил бы.
  expect(byRole(container, 'status')).toHaveLength(1);
  await act(async () => done());
});
