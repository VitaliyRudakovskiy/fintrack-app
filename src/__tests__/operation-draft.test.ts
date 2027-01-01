import {
  draftReducer,
  initialDraft,
  isSameInput,
  type Draft,
  type FormInput,
} from '@/components/operation/operationDraft';

const EXPENSE: Draft = {
  source: 'personal',
  type: 'expense',
  amountText: '42,7',
  pickedDate: '2026-12-27',
  note: ' Обед',
  categoryByType: { expense: 1, income: null },
};

test.each([
  [{}, 'personal', 'expense'],
  [{ type: 'income' }, 'personal', 'income'],
  [{ type: 'abc', source: 'abc' }, 'personal', 'expense'],
  [{ source: 'savings' }, 'savings', 'expense'],
  [{ source: 'savings', type: 'income' }, 'savings', 'expense'],
])('начало по адресу %j: %s, %s', (params, source, type) => {
  expect(initialDraft(params)).toEqual({
    source,
    type,
    amountText: '',
    pickedDate: null,
    note: '',
    categoryByType: { expense: null, income: null },
  });
});

test('смена типа меняет только тип, категория у каждого типа своя', () => {
  const income = draftReducer(EXPENSE, { set: 'type', type: 'income' });
  expect(income).toEqual({ ...EXPENSE, type: 'income' });
  const chosen = draftReducer(income, { set: 'category', type: 'income', id: 7 });
  expect(chosen.categoryByType).toEqual({ expense: 1, income: 7 });
  const back = draftReducer(chosen, { set: 'type', type: 'expense' });
  expect(back).toEqual({ ...EXPENSE, categoryByType: { expense: 1, income: 7 } });
});

test('прежняя операция заменяет ввод вместе с типом', () => {
  const draft = draftReducer(EXPENSE, {
    set: 'operation',
    operation: {
      kind: 'transaction',
      key: 'aaaaaaaa-0000-4000-8000-000000000001',
      profileId: 1,
      createdAt: 1,
      body: { amount_cents: 210000, type: 'income', category_id: 7, date: '2026-12-31' },
    },
  });
  expect(draft).toEqual({
    source: 'personal',
    type: 'income',
    amountText: '2100,00',
    pickedDate: '2026-12-31',
    note: '',
    categoryByType: { expense: 1, income: 7 },
  });
});

test('выбор сегодняшнего дня снова следует за календарём', () => {
  expect(draftReducer(EXPENSE, { set: 'date', date: null })).toEqual({
    ...EXPENSE,
    pickedDate: null,
  });
});

test('трата из копилки переводит форму в её режим, где типа нет', () => {
  const draft = draftReducer(
    { ...EXPENSE, type: 'income' },
    {
      set: 'operation',
      operation: {
        kind: 'savingsSpend',
        key: 'aaaaaaaa-0000-4000-8000-000000000001',
        profileId: 1,
        createdAt: 1,
        body: { amount_cents: 500, category_id: 3, date: '2026-12-31', note: 'Лампы' },
      },
    },
  );
  expect(draft).toEqual({
    source: 'savings',
    type: 'expense',
    amountText: '5,00',
    pickedDate: '2026-12-31',
    note: 'Лампы',
    categoryByType: { expense: 3, income: null },
  });
  expect(draftReducer(draft, { set: 'type', type: 'income' })).toBe(draft);
});

test('своя операция узнаётся по виду и всем полям', () => {
  const body = { amount_cents: 4270, category_id: 2, date: '2026-12-31' };
  const spend: FormInput = { kind: 'savingsSpend', body };
  const expense: FormInput = { kind: 'transaction', body: { ...body, type: 'expense' } };
  expect(isSameInput(null, expense)).toBe(false);
  expect(isSameInput({ ...expense }, expense)).toBe(true);
  expect(isSameInput({ ...spend }, spend)).toBe(true);
  expect(isSameInput(spend, expense)).toBe(false);
  for (const other of [
    { amount_cents: 1 },
    { type: 'income' as const },
    { category_id: 3 },
    { date: '2026-12-30' },
    { note: 'Обед' },
  ]) {
    expect(isSameInput({ kind: 'transaction', body: { ...expense.body, ...other } }, expense)).toBe(
      false,
    );
  }
});
