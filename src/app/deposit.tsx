import { useLocalSearchParams } from 'expo-router';

import { DepositForm } from '@/components/operation/DepositForm';

export default function DepositScreen() {
  const { goalId, amount } = useLocalSearchParams<{ goalId?: string; amount?: string }>();
  return <DepositForm goalId={goalId} amount={amount} />;
}
