import type { MoneyState } from '@/api/useMoneyMutation';

import { joinMoneyForms } from './joinMoneyForms';
import type { FormInput, FormOperation, Source } from './operationDraft';
import { useMoneyForm } from './useMoneyForm';

/** Отправка формы, которая пишет операции и с личного баланса, и из копилки. */
export function useOperationMoney(
  source: Source,
  profileId: number | null,
  onUnsureClose?: () => void,
) {
  const personal = useMoneyForm('transaction', profileId, onUnsureClose);
  const savings = useMoneyForm('savingsSpend', profileId, onUnsureClose);
  const form =
    source === 'savings' ? joinMoneyForms(savings, personal) : joinMoneyForms(personal, savings);

  return {
    ...form,
    operation: form.operation as FormOperation | null,
    send: (input: FormInput): Promise<MoneyState> =>
      input.kind === 'savingsSpend'
        ? savings.send({ body: input.body })
        : personal.send({ body: input.body }),
  };
}
