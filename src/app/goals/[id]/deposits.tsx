import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';

import { getGoal, getGoalDeposits } from '@/api/goals';
import { queryKeys } from '@/api/keys';
import { DepositList } from '@/components/deposit/DepositList';
import { DepositsLayer } from '@/components/deposit/DepositsLayer';
import { useDepositPages } from '@/components/deposit/useDepositPages';
import { isNotFound, useLeaveMissingGoal } from '@/components/goal/useLeaveMissingGoal';
import { Screen } from '@/components/ui/Screen';
import { parseGoalId } from '@/lib/goals';
import { formatMoney } from '@/lib/money';

export default function GoalDepositsScreen() {
  const goalId = parseGoalId(useLocalSearchParams<{ id: string }>().id);
  const id = goalId ?? 0;
  const goal = useQuery({
    queryKey: queryKeys.goals.detail(id),
    queryFn: ({ signal }) => getGoal(id, signal),
    enabled: goalId !== null,
  });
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

  return (
    <Screen topColor="goal">
      <DepositList
        list={list}
        owner={goal}
        hideError={missing}
        refreshed={[queryKeys.goalDeposits.pages(id), queryKeys.goals.detail(id)]}
        header={
          <DepositsLayer tone="goal" name={data?.name ?? unknown} caption={caption ?? unknown} />
        }
      />
    </Screen>
  );
}
