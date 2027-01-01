import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import type { Deposit } from '@/api/deposits';
import { getGoal, getGoalDeposits } from '@/api/goals';
import { queryKeys } from '@/api/keys';
import { CancelDepositDialog } from '@/components/deposit/CancelDepositDialog';
import { CANCEL_RESULT, type CancelRequest } from '@/components/deposit/cancelDepositText';
import { DepositList } from '@/components/deposit/DepositList';
import { DepositsLayer } from '@/components/deposit/DepositsLayer';
import { useDepositPages } from '@/components/deposit/useDepositPages';
import { isNotFound, useLeaveMissingGoal } from '@/components/goal/useLeaveMissingGoal';
import { useFreshRead } from '@/components/operation/useFreshRead';
import { Screen } from '@/components/ui/Screen';
import { useSnackbar } from '@/components/ui/Snackbar';
import { parseGoalId } from '@/lib/goals';
import { formatMoney } from '@/lib/money';

export default function GoalDepositsScreen() {
  const goalId = parseGoalId(useLocalSearchParams<{ id: string }>().id);
  const id = goalId ?? 0;
  const query = {
    queryKey: queryKeys.goals.detail(id),
    queryFn: ({ signal }: { signal: AbortSignal }) => getGoal(id, signal),
  };
  const goal = useQuery({ ...query, enabled: goalId !== null });
  const list = useDepositPages(
    queryKeys.goalDeposits.pages(id),
    (page, signal) => getGoalDeposits(id, page, signal),
    goalId !== null,
  );

  const missing = goalId === null || isNotFound(goal.error) || isNotFound(list.error);
  useLeaveMissingGoal(missing);

  const { data } = goal;
  const unknown = goal.isError ? null : undefined;
  const caption =
    data &&
    (data.status === 'archived'
      ? `Потрачено ${formatMoney(data.archived_amount_cents ?? 0)}`
      : `Накоплено ${formatMoney(data.current_cents)}`);

  const { show } = useSnackbar();
  const readFresh = useFreshRead(query);
  const [request, setRequest] = useState<CancelRequest | null>(null);
  const ask = (deposit: Deposit) =>
    readFresh(({ status, name, current_cents }) => {
      if (status === 'archived') {
        show({ tone: 'error', message: CANCEL_RESULT.archived });
        return;
      }
      setRequest({
        target: { kind: 'goalDeposit', id: deposit.id, goalId: id },
        deposit,
        name,
        currentCents: current_cents,
      });
    });

  return (
    <Screen topColor="goal">
      <DepositList
        list={list}
        owner={goal}
        hideError={missing}
        onPress={data?.status === 'active' ? ask : undefined}
        refreshed={[queryKeys.goalDeposits.pages(id), queryKeys.goals.detail(id)]}
        header={
          <DepositsLayer tone="goal" name={data?.name ?? unknown} caption={caption ?? unknown} />
        }
      />
      <CancelDepositDialog request={request} onClose={() => setRequest(null)} />
    </Screen>
  );
}
