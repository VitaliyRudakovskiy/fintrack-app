import { joinMoneyForms } from '@/components/operation/joinMoneyForms';

type Form = Parameters<typeof joinMoneyForms>[0];

const form = (fields: Partial<Form> = {}): Form =>
  ({
    locked: false,
    sending: false,
    closeBlocked: false,
    showsNext: true,
    operation: null,
    banner: null,
    ...fields,
  }) as Form;

test.each(['locked', 'sending', 'closeBlocked'] as const)(
  '%s: запирает и выбранный вид, и другой',
  (field) => {
    expect(joinMoneyForms(form(), form())[field]).toBe(false);
    expect(joinMoneyForms(form({ [field]: true }), form())[field]).toBe(true);
    expect(joinMoneyForms(form(), form({ [field]: true }))[field]).toBe(true);
  },
);

test('пока другой вид не завершён, новую сумму не вводят', () => {
  expect(joinMoneyForms(form(), form()).showsNext).toBe(true);
  expect(joinMoneyForms(form(), form({ locked: true })).showsNext).toBe(false);
});
