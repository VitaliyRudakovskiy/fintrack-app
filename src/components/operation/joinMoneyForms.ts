import type { useMoneyForm } from './useMoneyForm';

type MoneyForm = Omit<ReturnType<typeof useMoneyForm>, 'send'>;

/**
 * Форма, которая пишет операции двух видов: показывает ту, что выбрана сейчас. Незавершённая
 * операция любого из них запирает её: иначе вторая ушла бы с новым ключом.
 */
export function joinMoneyForms(current: MoneyForm, other: MoneyForm): MoneyForm {
  return {
    ...current,
    locked: current.locked || other.locked,
    sending: current.sending || other.sending,
    closeBlocked: current.closeBlocked || other.closeBlocked,
    showsNext: current.showsNext && !other.locked,
    /** Её данные форма и показывает: другой вид значит, что отправлял не этот экран. */
    operation: current.operation ?? other.operation,
    clearRefusal: () => {
      current.clearRefusal();
      other.clearRefusal();
    },
  };
}
