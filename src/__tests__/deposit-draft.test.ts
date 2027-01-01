import type { Goal } from '@/api/goals';
import {
  depositInput,
  depositReducer,
  initialDeposit,
  isShown,
  lostGoal,
  type DepositInput,
} from '@/components/deposit/depositDraft';

const EMPTY = { recipient: 'savings', lost: null, amountText: '', note: '' };

test.each([
  [{}, {}],
  [
    { goalId: '7', amount: '5000' },
    { recipient: 7, amountText: '50,00' },
  ],
  [{ amount: '1' }, { amountText: '0,01' }],
  [{ amount: '99999999999' }, { amountText: '999999999,99' }],
])('параметры %j', (params, expected) => {
  expect(initialDeposit(params)).toEqual({ ...EMPTY, ...expected });
});

test.each(['', '0', '-5', '1.5', '1e3', 'abc', ' 5', '05', '999999999999'])(
  'мусор «%s» в сумме и цели пропущен',
  (text) => {
    expect(initialDeposit({ amount: text }).amountText).toBe('');
    if (text !== '999999999999') expect(initialDeposit({ goalId: text }).recipient).toBe('savings');
  },
);

test('тело запроса: цель отдельно, заметка без пробелов, пустой нет', () => {
  const draft = { ...initialDeposit({ goalId: '7', amount: '5000' }), note: ' С премии ' };
  expect(depositInput(draft)).toEqual({
    kind: 'goalDeposit',
    goalId: 7,
    body: { amount_cents: 5000, note: 'С премии' },
  });
  expect(depositInput({ ...draft, recipient: 'savings', note: '  ' })).toEqual({
    kind: 'savingsDeposit',
    body: { amount_cents: 5000 },
  });
  expect(depositInput({ ...draft, recipient: null })).toBeNull();
  for (const amountText of ['', '0', '0,0']) {
    expect(depositInput({ ...draft, amountText })).toBeNull();
  }
});

test('цель пропала: сумма и заметка остаются, новый выбор снимает причину', () => {
  const draft = { ...initialDeposit({ goalId: '7', amount: '5000' }), note: 'А' };
  const lost = depositReducer(draft, { set: 'lost', lost: 'closed' });
  expect(lost).toEqual({ recipient: null, lost: 'closed', amountText: '50,00', note: 'А' });
  expect(depositReducer(lost, { set: 'recipient', recipient: 8 })).toEqual({
    ...draft,
    recipient: 8,
  });
});

const GOALS = [
  { id: 7, status: 'active' },
  { id: 9, status: 'archived' },
] as Goal[];

test.each([
  ['savings', GOALS, true, null],
  [7, GOALS, true, null],
  [9, GOALS, false, 'closed'],
  [5, GOALS, true, 'deleted'],
  [5, GOALS, false, null],
  [5, undefined, true, null],
  [null, GOALS, true, null],
] as const)('получатель %s: %#', (recipient, goals, fresh, expected) => {
  expect(lostGoal(recipient, goals, fresh)).toBe(expected);
});

test.each<[string, DepositInput, boolean]>([
  ['та же', { kind: 'goalDeposit', goalId: 7, body: { amount_cents: 5000, note: 'Аванс' } }, true],
  [
    'другая цель',
    { kind: 'goalDeposit', goalId: 8, body: { amount_cents: 5000, note: 'Аванс' } },
    false,
  ],
  ['копилка', { kind: 'savingsDeposit', body: { amount_cents: 5000, note: 'Аванс' } }, false],
  [
    'другая сумма',
    { kind: 'goalDeposit', goalId: 7, body: { amount_cents: 5001, note: 'Аванс' } },
    false,
  ],
  ['без заметки', { kind: 'goalDeposit', goalId: 7, body: { amount_cents: 5000 } }, false],
])('на экране показана эта операция: %s', (_name, operation, shown) => {
  const draft = { recipient: 7, lost: null, amountText: '50', note: ' Аванс ' };
  expect(isShown(draft, operation)).toBe(shown);
});
