import type { QueryClient } from '@tanstack/react-query';
import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { getCategories, type Category } from '@/api/categories';
import { queryKeys } from '@/api/keys';
import { STALE_TIME_MS } from '@/api/queryClient';
import { getSummary, type Summary } from '@/api/reports';
import { getTransactions } from '@/api/transactions';
import OperationsScreen from '@/app/(tabs)/operations';
import ReportScreen from '@/app/(tabs)/report';
import { OperationFiltersProvider } from '@/lib/operationFilters';
import { PeriodProvider } from '@/lib/period';
import { returnToScreen, useFocusEffectMock as mockFocusEffect } from '@/test-utils/focus';
import { byRole, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => ({}),
  useFocusEffect: (effect: () => void) => mockFocusEffect(effect),
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/components/ui/Snackbar', () => ({
  useSnackbarOffset: jest.fn(),
  useSnackbar: () => ({ show: jest.fn() }),
}));
jest.mock('@/api/useMe', () => ({ useMe: () => ({ data: { id: 1 } }) }));
jest.mock('@/api/categories', () => ({ getCategories: jest.fn() }));
jest.mock('@/api/profiles', () => ({ getProfiles: async () => [] }));
jest.mock('@/api/reports', () => ({ getSummary: jest.fn() }));
jest.mock('@/api/transactions', () => ({ getTransactions: jest.fn() }));

const loadCategories = jest.mocked(getCategories);
const load = jest.mocked(getTransactions);
const OLD = [{ id: 1, name: 'Кафе', type: 'expense', icon: null, color: null }] as Category[];
const NEW = [...OLD, { ...OLD[0], id: 9, name: 'Ремонт' }];

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  loadCategories.mockReset().mockResolvedValue(OLD);
  load.mockReset().mockResolvedValue([]);
  jest.mocked(getSummary).mockResolvedValue({
    income_cents: 0,
    expense_cents: 500,
    balance_cents: -500,
    by_category: [{ category_id: 9, name: 'Ремонт', type: 'expense', amount_cents: 500 }],
  } as Summary);
});

afterEach(() => {
  jest.useRealTimers();
});

/** Нажатие на новую категорию в отчёте. */
async function choose(container: TestInstance) {
  const row = byRole(container, 'button').find((node) =>
    String(node.props.accessibilityLabel).startsWith('Ремонт'),
  )!;
  await press(row);
  await wait(0);
}

/** Оба раздела уже открывали: вкладки остаются смонтированными. */
async function openNewCategory(ageMs: number, react: (client: QueryClient) => void) {
  const { container, client } = await renderScreen(
    <PeriodProvider>
      <OperationFiltersProvider>
        <OperationsScreen />
        <ReportScreen />
      </OperationFiltersProvider>
    </PeriodProvider>,
  );
  await wait(ageMs);
  loadCategories.mockClear();
  load.mockClear();
  await act(async () => react(client));
  await choose(container);
  return { container, client };
}
/** Чип «Категория»: подпись и выбран ли он. */
const chip = (container: TestInstance) => {
  const { accessibilityLabel, accessibilityState } = byRole(container, 'button')[2].props;
  return [accessibilityLabel, accessibilityState?.selected === true];
};
const lastFilter = () => load.mock.lastCall?.[0]?.category_id;

describe.each([0, STALE_TIME_MS + 1000])('списку категорий %d мс', (age) => {
  test('категория новее списка: фильтр на месте, список перечитан один раз', async () => {
    const reply = deferred<Category[]>();
    const { container } = await openNewCategory(age, () =>
      loadCategories.mockReturnValue(reply.promise),
    );
    expect(chip(container)).toEqual(['Категория', true]);
    expect(lastFilter()).toBe(9);
    await act(async () => reply.resolve(NEW));
    await wait(0);
    expect(chip(container)).toEqual(['Ремонт', true]);
    expect(lastFilter()).toBe(9);
    expect(loadCategories).toHaveBeenCalledTimes(1);
  });

  test('категории нет и в новом списке: фильтр снят', async () => {
    const { container } = await openNewCategory(age, () => {});
    await wait(0);
    expect(chip(container)).toEqual(['Категория', false]);
    expect(lastFilter()).toBeUndefined();
    expect(loadCategories).toHaveBeenCalledTimes(1);
  });

  test('список не перечитался: фильтр остаётся, запросы не повторяются; удачный потом решает', async () => {
    const { container, client } = await openNewCategory(age, () =>
      loadCategories.mockRejectedValue(new Error('нет сети')),
    );
    await wait(5000);
    expect(chip(container)).toEqual(['Категория', true]);
    expect(lastFilter()).toBe(9);
    expect(loadCategories).toHaveBeenCalledTimes(1);

    loadCategories.mockResolvedValue(OLD);
    await act(async () => client.refetchQueries({ queryKey: queryKeys.categories }));
    await wait(0);
    expect(chip(container)).toEqual(['Категория', false]);
  });
});

test('фильтр сняли, ту же категорию выбрали снова: решает список, запрошенный после выбора', async () => {
  const { container } = await openNewCategory(0, () => {});
  expect(chip(container)).toEqual(['Категория', false]);
  expect(loadCategories).toHaveBeenCalledTimes(1);

  const reply = deferred<Category[]>();
  loadCategories.mockReturnValue(reply.promise);
  await returnToScreen();
  await choose(container);
  expect(chip(container)).toEqual(['Категория', true]);
  expect(lastFilter()).toBe(9);
  expect(loadCategories).toHaveBeenCalledTimes(2);
  await act(async () => reply.resolve(NEW));
  await wait(0);
  expect(chip(container)).toEqual(['Ремонт', true]);
  expect(lastFilter()).toBe(9);
});

test('запрос, начатый до перехода, фильтр не снимает', async () => {
  const early = deferred<Category[]>();
  const fresh = deferred<Category[]>();
  const { container } = await openNewCategory(0, (client) => {
    loadCategories.mockReturnValueOnce(early.promise).mockReturnValueOnce(fresh.promise);
    void client.refetchQueries({ queryKey: queryKeys.categories });
  });
  await act(async () => early.resolve(OLD));
  await wait(0);
  expect(chip(container)).toEqual(['Категория', true]);
  await act(async () => fresh.resolve(NEW));
  await wait(0);
  expect(chip(container)).toEqual(['Ремонт', true]);
});
