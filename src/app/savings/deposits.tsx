import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import type { Deposit } from '@/api/deposits';
import { queryKeys } from '@/api/keys';
import { getSavings, getSavingsDeposits } from '@/api/savings';
import { CancelDepositDialog } from '@/components/deposit/CancelDepositDialog';
import type { CancelRequest } from '@/components/deposit/cancelDepositText';
import { DepositList } from '@/components/deposit/DepositList';
import { DepositsLayer } from '@/components/deposit/DepositsLayer';
import { useDepositPages } from '@/components/deposit/useDepositPages';
import { useFreshRead } from '@/components/operation/useFreshRead';
import { Screen } from '@/components/ui/Screen';
import { formatMoney } from '@/lib/money';

const KEYS = [queryKeys.savingsDeposits.all, queryKeys.savings];
const SAVINGS = {
  queryKey: queryKeys.savings,
  queryFn: ({ signal }: { signal: AbortSignal }) => getSavings(signal),
};

export default function SavingsDepositsScreen() {
  const { data, isError } = useQuery(SAVINGS);
  const list = useDepositPages(queryKeys.savingsDeposits.pages, getSavingsDeposits);
  const sum = data && `Сейчас в копилке ${formatMoney(data.balance_cents)}`;

  const readFresh = useFreshRead(SAVINGS);
  const [request, setRequest] = useState<CancelRequest | null>(null);
  const ask = (deposit: Deposit) =>
    readFresh(({ balance_cents }) =>
      setRequest({
        target: { kind: 'savingsDeposit', id: deposit.id },
        deposit,
        name: 'Копилка',
        currentCents: balance_cents,
      }),
    );

  return (
    <Screen topColor="savings">
      <DepositList
        list={list}
        onPress={ask}
        refreshed={KEYS}
        header={
          <DepositsLayer
            tone="savings"
            name="Общая копилка"
            caption={sum ?? (isError ? null : undefined)}
          />
        }
      />
      <CancelDepositDialog request={request} onClose={() => setRequest(null)} />
    </Screen>
  );
}
