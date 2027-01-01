import type { MoneyState } from '@/api/useMoneyMutation';

import type { FormInput, FormOperation, Source } from './operationDraft';
import { useMoneyForm } from './useMoneyForm';

/**
 * Отправка формы, которая пишет операции двух видов. Незавершённая операция любого из них
 * запирает форму: иначе вторая ушла бы с новым ключом.
 */
export function useOperationMoney(
  source: Source,
  profileId: number | null,
  onUnsureClose?: () => void,
) {
  const personal = useMoneyForm('transaction', profileId, onUnsureClose);
  const savings = useMoneyForm('savingsSpend', profileId, onUnsureClose);
  const [current, other] = source === 'savings' ? [savings, personal] : [personal, savings];
  const operation = current.operation ?? other.operation;

  return {
    ...current,
    locked: current.locked || other.locked,
    sending: current.sending || other.sending,
    closeBlocked: current.closeBlocked || other.closeBlocked,
    showsNext: current.showsNext && !other.locked,
    /** Её данные форма и показывает: другой источник значит, что отправлял не этот экран. */
    operation: operation as FormOperation | null,
    send: (input: FormInput): Promise<MoneyState> =>
      input.kind === 'savingsSpend'
        ? savings.send({ body: input.body })
        : personal.send({ body: input.body }),
    clearRefusal: () => {
      personal.clearRefusal();
      savings.clearRefusal();
    },
  };
}
