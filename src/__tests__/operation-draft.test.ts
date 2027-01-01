import {
  draftReducer,
  initialDraft,
  isSameBody,
  type Draft,
  type FormBody,
} from '@/components/operation/operationDraft';

const EXPENSE: Draft = {
  type: 'expense',
  amountText: '42,7',
  pickedDate: '2026-12-27',
  note: ' Обед',
  categoryByType: { expense: 1, income: null },
};

test.each([
  [{}, 'expense'],
  [{ type: 'income' }, 'income'],
  [{ type: 'abc' }, 'expense'],
])('начало по адресу %j: %s', (params, type) => {
  expect(initialDraft(params)).toEqual({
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

test('своя операция узнаётся по всем полям', () => {
  const body: FormBody = {
    amount_cents: 4270,
    type: 'expense',
    category_id: 2,
    date: '2026-12-31',
  };
  expect(isSameBody(null, body)).toBe(false);
  expect(isSameBody({ ...body }, body)).toBe(true);
  for (const other of [
    { amount_cents: 1 },
    { type: 'income' as const },
    { category_id: 3 },
    { date: '2026-12-30' },
    { note: 'Обед' },
  ]) {
    expect(isSameBody({ ...body, ...other }, body)).toBe(false);
  }
});
