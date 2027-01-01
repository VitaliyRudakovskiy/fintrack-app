import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { resetMoneyState } from '@/api/useMoneyMutation';
import { OperationForm } from '@/components/operation/OperationForm';
import { byRole, flatStyle, press } from '@/test-utils/render';
import { renderScreen, wait } from '@/test-utils/screen';

const mockNavigation = { setOptions: jest.fn() };
jest.mock('expo-router', () => ({
  router: {},
  useNavigation: () => mockNavigation,
  usePreventRemove: jest.fn(),
  useIsFocused: () => true,
  useFocusEffect: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));
jest.mock('@/lib/storage', () => ({ getItem: async () => ({ ok: true, value: null }) }));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: jest.fn() }) }));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('@/api/auth', () => ({ getMe: async () => ({ id: 1, balance_cents: 128450 }) }));
jest.mock('@/api/categories', () => ({
  getCategories: async () =>
    Array.from({ length: 9 }, (_, index) => ({
      id: index + 1,
      name: `К${index + 1}`,
      type: 'expense',
      icon: null,
      color: null,
    })),
}));
jest.mock('@/api/transactions', () => ({ getTransactions: async () => [] }));
jest.mock('@/api/savings', () => ({ getSavings: async () => ({ balance_cents: 500000 }) }));
jest.mock('@/api/money', () => ({ sendMoneyOperation: jest.fn() }));
jest.mock('@/api/invalidate', () => ({ invalidateAfter: async () => {} }));

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  resetMoneyState();
});

afterEach(() => {
  jest.useRealTimers();
});

const byId = (container: TestInstance, id: string) =>
  container.queryAll((node) => node.props.testID === id)[0];
const scroll = (container: TestInstance) =>
  container.queryAll((node) => node.type === 'RCTScrollView')[0];
const area = (container: TestInstance, height: number) =>
  act(async () =>
    byId(container, 'entry-middle').props.onLayout({ nativeEvent: { layout: { height } } }),
  );
const content = (container: TestInstance, height: number) =>
  act(async () => scroll(container).props.onContentSizeChange(360, height));
const measure = async (container: TestInstance, available: number, needed: number) => {
  await area(container, available);
  await content(container, needed);
};
const tiles = (container: TestInstance) =>
  byRole(container, 'button')
    .map((node) => node.props.accessibilityLabel as string)
    .filter((label) => /^(К\d|Все)$/.test(label));
const visible = (container: TestInstance) => flatStyle(byId(container, 'entry-area')).opacity !== 0;
const keyInFooter = (container: TestInstance) =>
  byRole(byId(container, 'screen-footer'), 'button').some(
    (node) => node.props.accessibilityLabel === '5',
  );
const tap = (container: TestInstance, label: string) =>
  press(byRole(container, 'button').find((node) => node.props.accessibilityLabel === label)!);

const show = async (props = {}) => (await renderScreen(<OperationForm {...props} />)).container;
const REGULAR = ['К1', 'К2', 'К3', 'К4', 'К5', 'К6', 'К7', 'Все'];
const COMPACT = ['К1', 'К2', 'К3', 'Все'];

test('помещается вместе с ошибкой в две строки: обычная раскладка', async () => {
  const container = await show();
  expect(visible(container)).toBe(false);
  await area(container, 300);
  expect(visible(container)).toBe(false);
  await content(container, 240);
  expect(visible(container)).toBe(true);
  expect(tiles(container)).toEqual(REGULAR);
});

test('не хватает одной точки: один ряд, клавиши у кнопки', async () => {
  const container = await show();
  await measure(container, 299, 240);
  // Размеры прежней раскладки не решают за новую.
  expect(visible(container)).toBe(false);
  expect(tiles(container)).toEqual(COMPACT);
  await measure(container, 240, 180);
  expect(visible(container)).toBe(true);
  expect(tiles(container)).toEqual(COMPACT);
  expect(keyInFooter(container)).toBe(true);
});

test('не помещается и один ряд: прокрутка, внизу только кнопка', async () => {
  const container = await show();
  await measure(container, 100, 240);
  await measure(container, 100, 180);
  expect(visible(container)).toBe(true);
  expect(tiles(container)).toEqual(COMPACT);
  expect(keyInFooter(container)).toBe(false);
  await tap(container, '5');
  expect(byRole(byId(container, 'screen-footer'), 'button')).toHaveLength(1);
});

test('выбранная раскладка не меняется от высоты, типа и источника', async () => {
  const container = await show();
  await measure(container, 300, 240);
  await measure(container, 90, 240);
  await press(byRole(container, 'tab')[1]);
  await press(byRole(container, 'tab')[0]);
  await measure(container, 80, 400);
  expect(tiles(container)).toEqual(REGULAR);

  const low = await show({ source: 'savings' });
  await measure(low, 200, 240);
  await measure(low, 250, 180);
  await measure(low, 900, 180);
  expect(tiles(low)).toEqual(COMPACT);
});

test('середине не осталось места совсем: форма с прокруткой, а не пустой экран', async () => {
  const container = await show();
  await measure(container, 0, 240);
  expect(tiles(container)).toEqual(COMPACT);
  await measure(container, 0, 180);
  expect(visible(container)).toBe(true);
  expect(keyInFooter(container)).toBe(false);
});

test('содержимое ещё не измерено: раскладку не выбирает', async () => {
  const container = await show();
  await measure(container, 300, 0);
  expect(visible(container)).toBe(false);
  expect(tiles(container)).toEqual(REGULAR);
  await content(container, 240);
  expect(visible(container)).toBe(true);
});

test('восьмая категория из «Все» встаёт на третье место', async () => {
  const container = await show();
  await measure(container, 200, 240);
  await measure(container, 250, 180);
  await tap(container, 'Все');
  await tap(container, 'К8');
  await wait(1000);
  expect(tiles(container)).toEqual(['К1', 'К2', 'К8', 'Все']);
});
