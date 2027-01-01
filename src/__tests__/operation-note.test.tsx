import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { getMe } from '@/api/auth';
import { getCategories } from '@/api/categories';
import { NoResponseError } from '@/api/client';
import { sendMoneyOperation } from '@/api/money';
import { resetMoneyState } from '@/api/useMoneyMutation';
import { OperationForm } from '@/components/operation/OperationForm';
import type { PendingOperation } from '@/lib/pendingOperationStorage';
import { STORAGE_KEYS } from '@/lib/storageKeys';
import { useFocusEffectMock as mockFocusEffect } from '@/test-utils/focus';
import { byRole, press } from '@/test-utils/render';
import { renderScreen, wait } from '@/test-utils/screen';

const mockStored = new Map<string, string>();
const mockNavigation = { setOptions: jest.fn() };
jest.mock('expo-router', () => ({
  router: { canGoBack: () => true, back: jest.fn() },
  useNavigation: () => mockNavigation,
  usePreventRemove: jest.fn(),
  useIsFocused: () => true,
  useFocusEffect: (effect: () => void) => mockFocusEffect(effect),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'bbbbbbbb-0000-4000-8000-000000000001' }));
jest.mock('@/lib/storage', () => ({
  getItem: async (key: string) => ({ ok: true, value: mockStored.get(key) ?? null }),
  setItem: async (key: string, value: string) => Boolean(mockStored.set(key, value)),
  removeItem: async (key: string) => mockStored.delete(key) || true,
}));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: jest.fn() }) }));
jest.mock('@/api/session', () => ({ useSession: () => ({ status: 'signedIn' }) }));
jest.mock('@/api/auth', () => ({ getMe: jest.fn() }));
jest.mock('@/api/categories', () => ({ getCategories: jest.fn() }));
jest.mock('@/api/transactions', () => ({ getTransactions: async () => [] }));
jest.mock('@/api/money', () => ({ sendMoneyOperation: jest.fn() }));
jest.mock('@/api/invalidate', () => ({ invalidateAfter: async () => {} }));

const sendMoney = jest.mocked(sendMoneyOperation);

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
  resetMoneyState();
  mockStored.clear();
  jest.mocked(getMe).mockResolvedValue({ id: 1, balance_cents: 100 } as never);
  jest
    .mocked(getCategories)
    .mockResolvedValue([
      { id: 2, name: 'Кафе', type: 'expense', icon: null, color: null },
    ] as never);
  sendMoney.mockReset().mockResolvedValue({ id: 5 });
});

afterEach(() => {
  jest.useRealTimers();
});

const note = (container: TestInstance) =>
  container.queryAll((node) => node.props.placeholder === 'Заметка')[0];
const write = (container: TestInstance, text: string) =>
  act(async () => note(container).props.onChangeText(text));
const has = (container: TestInstance, label: string) =>
  byRole(container, 'button').some((node) => node.props.accessibilityLabel === label);
const tap = async (container: TestInstance, ...labels: string[]) => {
  for (const label of labels) {
    await press(
      byRole(container, 'button').find((node) => node.props.accessibilityLabel === label)!,
    );
  }
};

test.each([
  ['  Евроопт  ', { note: 'Евроопт' }],
  ['   ', {}],
  ['', {}],
])('заметка «%s» уходит как %j', async (text, expected) => {
  const { container } = await renderScreen(<OperationForm />);
  await tap(container, '5', 'Кафе');
  await write(container, text);
  await tap(container, 'Записать расход');
  await wait(0);
  expect(sendMoney.mock.calls.map(([{ body }]) => body)).toEqual([
    { amount_cents: 500, type: 'expense', category_id: 2, date: '2026-12-30', ...expected },
  ]);
});

test('пока курсор в заметке, клавиатуры суммы нет, кнопка на месте', async () => {
  const { container } = await renderScreen(<OperationForm />);
  await tap(container, '5', 'Кафе');
  await act(async () => note(container).props.onFocus({}));
  expect(has(container, '5')).toBe(false);
  expect(has(container, 'Записать расход')).toBe(true);
  await act(async () => note(container).props.onBlur({}));
  expect(has(container, '5')).toBe(true);
});

test('смена типа заметку не меняет', async () => {
  const { container } = await renderScreen(<OperationForm />);
  await write(container, ' Обед ');
  await press(byRole(container, 'tab')[1]);
  expect(note(container).props.value).toBe(' Обед ');
});

test('нет ответа: заметка видна и заперта, повтор уходит с ней же', async () => {
  sendMoney.mockRejectedValueOnce(new NoResponseError('network', null));
  const { container } = await renderScreen(<OperationForm />);
  await tap(container, '5', 'Кафе');
  await write(container, 'Обед');
  await tap(container, 'Записать расход');
  await wait(0);
  expect(note(container).props).toMatchObject({ value: 'Обед', editable: false });
  await tap(container, 'Повторить');
  await wait(0);
  expect(sendMoney.mock.calls[1]).toEqual(sendMoney.mock.calls[0]);
});

test('заметка незавершённой операции восстановлена', async () => {
  const operation: PendingOperation = {
    kind: 'transaction',
    key: 'aaaaaaaa-0000-4000-8000-000000000001',
    profileId: 1,
    createdAt: Date.now() - 1000,
    body: {
      amount_cents: 100,
      type: 'expense',
      category_id: 2,
      date: '2026-12-29',
      note: 'Подарок',
    },
  };
  mockStored.set(STORAGE_KEYS.pendingOperation, JSON.stringify(operation));
  const { container } = await renderScreen(<OperationForm />);
  expect(note(container).props.value).toBe('Подарок');
});
