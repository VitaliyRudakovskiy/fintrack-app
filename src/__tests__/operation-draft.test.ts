import { draftReducer, initialDraft, type Draft } from '@/components/operation/operationDraft';

const EXPENSE: Draft = {
  type: 'expense',
  amountText: '42,7',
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
    categoryByType: { expense: 1, income: 7 },
  });
});
