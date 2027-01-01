import { deleteConfirmText } from '@/components/operation/deleteConfirmText';

const EXPENSE = { amount_cents: 1840, type: 'expense', source: 'manual' } as const;
const INCOME = { ...EXPENSE, type: 'income' } as const;
const SAVINGS = { ...EXPENSE, source: 'savings_spend' } as const;
const MAXIM = 'Удалить операцию Максима?';
const OTHER = 'Удалить чужую операцию?';

test.each([
  [
    EXPENSE,
    'Максим',
    MAXIM,
    'Кафе, 18,40. Деньги вернутся на баланс Максима. Восстановить операцию нельзя.',
  ],
  [
    INCOME,
    'Максим',
    MAXIM,
    'Кафе, 18,40. Деньги спишутся с баланса Максима. Восстановить операцию нельзя.',
  ],
  [
    SAVINGS,
    'Максим',
    MAXIM,
    'Кафе, 18,40. Деньги вернутся в копилку. Восстановить операцию нельзя.',
  ],
  [EXPENSE, 'John', OTHER, 'Автор: John. Деньги вернутся на баланс автора.'],
  [INCOME, 'John', OTHER, 'Автор: John. Деньги спишутся с баланса автора.'],
  [SAVINGS, 'John', OTHER, 'Автор: John. Деньги вернутся в копилку.'],
])('%j, %s', (operation, author, title, message) => {
  expect(deleteConfirmText(operation, author, 'Кафе')).toEqual({ title, message });
});

test('название категории неизвестно', () => {
  expect(deleteConfirmText(EXPENSE, 'Анна', undefined)).toEqual({
    title: 'Удалить операцию Анны?',
    message: 'Операция, 18,40. Деньги вернутся на баланс Анны. Восстановить операцию нельзя.',
  });
});
