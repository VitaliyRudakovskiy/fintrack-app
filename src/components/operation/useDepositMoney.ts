import type { MoneyState } from '@/api/useMoneyMutation';
import type { DepositInput, DepositOperation, Recipient } from '@/components/deposit/depositDraft';

import { joinMoneyForms } from './joinMoneyForms';
import { useMoneyForm } from './useMoneyForm';

/** Отправка формы, которая пополняет и копилку, и цель. */
export function useDepositMoney(
  recipient: Recipient,
  profileId: number | null,
  onUnsureClose?: () => void,
) {
  const savings = useMoneyForm('savingsDeposit', profileId, onUnsureClose);
  const goal = useMoneyForm('goalDeposit', profileId, onUnsureClose);
  const form =
    recipient === 'savings' ? joinMoneyForms(savings, goal) : joinMoneyForms(goal, savings);

  return {
    ...form,
    operation: form.operation as DepositOperation | null,
    send: (input: DepositInput): Promise<MoneyState> =>
      input.kind === 'goalDeposit'
        ? goal.send({ goalId: input.goalId, body: input.body })
        : savings.send({ body: input.body }),
  };
}
