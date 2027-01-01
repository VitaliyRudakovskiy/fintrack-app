import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/api/keys';
import { getSavings, getSavingsDeposits } from '@/api/savings';
import { DepositList } from '@/components/deposit/DepositList';
import { DepositsLayer } from '@/components/deposit/DepositsLayer';
import { useDepositPages } from '@/components/deposit/useDepositPages';
import { Screen } from '@/components/ui/Screen';
import { formatMoney } from '@/lib/money';

const KEYS = [queryKeys.savingsDeposits.all, queryKeys.savings];

export default function SavingsDepositsScreen() {
  const { data, isError } = useQuery({
    queryKey: queryKeys.savings,
    queryFn: ({ signal }) => getSavings(signal),
  });
  const list = useDepositPages(queryKeys.savingsDeposits.pages, getSavingsDeposits);
  const sum = data && `Сейчас в копилке ${formatMoney(data.balance_cents)}`;

  return (
    <Screen topColor="savings">
      <DepositList
        list={list}
        refreshed={KEYS}
        header={
          <DepositsLayer
            tone="savings"
            name="Общая копилка"
            caption={sum ?? (isError ? null : undefined)}
          />
        }
      />
    </Screen>
  );
}
