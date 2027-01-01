import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import { getMe } from '@/api/auth';
import { ApiError, NoResponseError } from '@/api/client';
import { renewSession } from '@/api/currentSession';
import { invalidateAfter } from '@/api/invalidate';
import { cancelSavingsSpend } from '@/api/savings';
import { deleteTransaction, type Transaction } from '@/api/transactions';
import { OperationSheet } from '@/components/operation/OperationSheet';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
const mockShow = jest.fn();
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: mockShow }) }));
jest.mock('@/api/invalidate', () => ({ invalidateAfter: jest.fn(async () => {}) }));
jest.mock('@/api/savings', () => ({ cancelSavingsSpend: jest.fn() }));
jest.mock('@/api/transactions', () => ({ deleteTransaction: jest.fn() }));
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
  for (const mock of [onClose, mockShow, invalidateAfter]) jest.mocked(mock).mockClear();
  jest.mocked(deleteTransaction).mockReset().mockResolvedValue(undefined);
  jest
    .mocked(cancelSavingsSpend)
    .mockReset()
    .mockResolvedValue(undefined as never);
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

const buttons = (container: TestInstance, label: string) =>
  byRole(container, 'button').filter((node) => node.props.accessibilityLabel === label);
const DELETE = 'Удалить операцию';
const FAILED = 'Не удалось удалить. Попробуйте ещё раз';
const modal = (container: TestInstance) =>
  container.queryAll((node) => 'onRequestClose' in node.props)[0];

describe('удаление своей операции', () => {
  test.each<[string, Partial<Transaction>, string]>([
    [
      'расход',
      {},
      '42,70 вернутся на ваш баланс. Изменить операцию нельзя: удалите её и запишите новую.',
    ],
    [
      'доход',
      { type: 'income' },
      '42,70 спишутся с вашего баланса. Изменить операцию нельзя: удалите её и запишите новую.',
    ],
  ])('%s: пояснение, один DELETE, панель закрыта без сообщения', async (_name, fields, text) => {
    const { container } = await show(fields);
    expect(sees(container, text)).toBe(true);
    const reply = deferred<void>();
    jest.mocked(deleteTransaction).mockReturnValueOnce(reply.promise);
    const { onClick } = buttons(container, DELETE)[0].props;
    await act(async () => {
      onClick({ nativeEvent: {} });
      onClick({ nativeEvent: {} });
    });
    expect(jest.mocked(deleteTransaction).mock.calls).toEqual([[7]]);
    // Пока ответа нет, панель не закрыть.
    await act(async () => modal(container).props.onRequestClose());
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => reply.resolve());
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockShow).not.toHaveBeenCalled();
    expect(jest.mocked(invalidateAfter).mock.calls).toEqual([['transaction']]);
  });

  test('уже удалили: сообщение, данные обновлены', async () => {
    jest.mocked(deleteTransaction).mockRejectedValue(new ApiError(404, 'not_found'));
    const { container } = await show();
    await press(buttons(container, DELETE)[0]);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockShow.mock.calls).toEqual([[{ tone: 'success', message: 'Операцию уже удалили' }]]);
    expect(invalidateAfter).toHaveBeenCalledTimes(1);
  });

  test.each([new NoResponseError('network', null), new ApiError(500, 'internal_error')])(
    '%s: ошибка в панели, успех не показан, можно повторить',
    async (reason) => {
      jest.mocked(deleteTransaction).mockRejectedValueOnce(reason);
      const { container } = await show();
      await press(buttons(container, DELETE)[0]);
      expect(sees(container, FAILED)).toBe(true);
      expect(onClose).not.toHaveBeenCalled();
      expect(mockShow).not.toHaveBeenCalled();
      expect(invalidateAfter).toHaveBeenCalledTimes(1);
      await press(buttons(container, DELETE)[0]);
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(deleteTransaction).toHaveBeenCalledTimes(2);
    },
  );

  test('ошибка не переходит в следующее открытие', async () => {
    jest.mocked(deleteTransaction).mockRejectedValueOnce(new ApiError(500, 'internal_error'));
    const { container, rerender } = await show();
    await press(buttons(container, DELETE)[0]);
    await rerender(sheet(null));
    await rerender(sheet({ ...OPERATION, id: 8 }));
    expect(sees(container, FAILED)).toBe(false);
  });

  test('сеанс закончился: ни сообщения, ни нового запроса', async () => {
    const { container } = await show();
    jest.mocked(deleteTransaction).mockImplementationOnce(async () => {
      renewSession();
      throw new ApiError(401, 'unauthorized');
    });
    await press(buttons(container, DELETE)[0]);
    await press(buttons(container, DELETE)[0]);
    expect(deleteTransaction).toHaveBeenCalledTimes(1);
    expect(sees(container, FAILED)).toBe(false);
    expect(invalidateAfter).not.toHaveBeenCalled();
  });

  test('трата из копилки: своя отмена вместо DELETE, обновлена копилка', async () => {
    const { container } = await show({ source: 'savings_spend' });
    expect(sees(container, '42,70 вернутся в копилку, ваш баланс не изменится.')).toBe(true);
    const { onClick } = buttons(container, DELETE)[0].props;
    await act(async () => {
      onClick({ nativeEvent: {} });
      onClick({ nativeEvent: {} });
    });
    expect(jest.mocked(cancelSavingsSpend).mock.calls).toEqual([[7]]);
    expect(deleteTransaction).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(jest.mocked(invalidateAfter).mock.calls).toEqual([['savingsSpend']]);
  });

  test('трату из копилки уже отменили: сообщение, данные обновлены', async () => {
    jest.mocked(cancelSavingsSpend).mockRejectedValue(new ApiError(404, 'not_found'));
    const { container } = await show({ source: 'savings_spend' });
    await press(buttons(container, DELETE)[0]);
    expect(mockShow.mock.calls).toEqual([[{ tone: 'success', message: 'Операцию уже удалили' }]]);
    expect(jest.mocked(invalidateAfter).mock.calls).toEqual([['savingsSpend']]);
  });

  test('окна с вопросом нет', async () => {
    const { container } = await show();
    jest.mocked(deleteTransaction).mockReturnValueOnce(new Promise(() => {}));
    await press(buttons(container, DELETE)[0]);
    expect(buttons(container, 'Оставить')).toHaveLength(0);
  });

  test('профиль не загружен: кнопки нет', async () => {
    jest.mocked(getMe).mockReturnValue(new Promise(() => {}));
    expect(buttons((await show()).container, DELETE)).toHaveLength(0);
  });
});

describe('удаление чужой операции', () => {
  const TITLE = 'Удалить операцию Максима?';
  const ask = async (fields: Partial<Transaction> = {}) => {
    const view = await show({ author_id: 2, ...fields });
    await press(buttons(view.container, DELETE)[0]);
    return view.container;
  };
  const dialog = (container: TestInstance) =>
    container.queryAll(
      (node) => node.props['aria-label'] === TITLE && 'onRequestClose' in node.props,
    )[0];

  test('сначала вопрос, «Оставить» и «Назад» возвращают в панель без запроса', async () => {
    const container = await ask();
    expect(sees(container, TITLE)).toBe(true);
    expect(
      sees(
        container,
        'Продукты, 42,70. Деньги вернутся на баланс Максима. Восстановить операцию нельзя.',
      ),
    ).toBe(true);
    await press(buttons(container, 'Оставить')[0]);
    expect(sees(container, TITLE)).toBe(false);
    await press(buttons(container, DELETE)[0]);
    await act(async () => dialog(container).props.onRequestClose());
    expect(sees(container, TITLE)).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
    expect(deleteTransaction).not.toHaveBeenCalled();
  });

  test('«Удалить»: один запрос, пока он идёт, ничего не закрыть', async () => {
    const container = await ask();
    const reply = deferred<void>();
    jest.mocked(deleteTransaction).mockReturnValueOnce(reply.promise);
    const { onClick } = buttons(container, 'Удалить')[0].props;
    await act(async () => {
      onClick({ nativeEvent: {} });
      onClick({ nativeEvent: {} });
    });
    await press(buttons(container, 'Оставить')[0]);
    await act(async () => dialog(container).props.onRequestClose());
    await act(async () => modal(container).props.onRequestClose());
    expect(sees(container, TITLE)).toBe(true);
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => reply.resolve());
    expect(jest.mocked(deleteTransaction).mock.calls).toEqual([[7]]);
    expect(sees(container, TITLE)).toBe(false);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockShow).not.toHaveBeenCalled();
    expect(jest.mocked(invalidateAfter).mock.calls).toEqual([['transaction']]);
  });

  test('трата из копилки уходит своим запросом', async () => {
    const container = await ask({ source: 'savings_spend' });
    await press(buttons(container, 'Удалить')[0]);
    expect(jest.mocked(cancelSavingsSpend).mock.calls).toEqual([[7]]);
    expect(deleteTransaction).not.toHaveBeenCalled();
    expect(jest.mocked(invalidateAfter).mock.calls).toEqual([['savingsSpend']]);
  });

  test('ошибка в окне, затем «уже удалили»', async () => {
    const container = await ask();
    jest
      .mocked(deleteTransaction)
      .mockRejectedValueOnce(new NoResponseError('network', null))
      .mockRejectedValueOnce(new ApiError(404, 'not_found'));
    await press(buttons(container, 'Удалить')[0]);
    expect(byText(dialog(container), FAILED)).toHaveLength(1);
    expect(onClose).not.toHaveBeenCalled();

    // Новый вопрос начинается без прошлой ошибки.
    await press(buttons(container, 'Оставить')[0]);
    expect(sees(container, FAILED)).toBe(false);
    await press(buttons(container, DELETE)[0]);
    expect(sees(container, FAILED)).toBe(false);

    await press(buttons(container, 'Удалить')[0]);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockShow.mock.calls).toEqual([[{ tone: 'success', message: 'Операцию уже удалили' }]]);
  });

  test('панель закрылась вместе с окном: в следующий раз вопроса нет, пока не спросят', async () => {
    const { container, rerender } = await show({ author_id: 2 });
    await press(buttons(container, DELETE)[0]);
    await rerender(sheet(null));
    await wait(100);
    await rerender(sheet({ ...OPERATION, author_id: 2 }));
    expect(sees(container, TITLE)).toBe(false);
    await press(buttons(container, DELETE)[0]);
    expect(sees(container, TITLE)).toBe(true);
  });

  test('автор неизвестен: кнопки нет', async () => {
    expect(buttons((await show({ author_id: 9 })).container, DELETE)).toHaveLength(0);
  });
});
