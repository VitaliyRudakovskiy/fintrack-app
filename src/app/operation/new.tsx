import { useLocalSearchParams } from 'expo-router';

import { ExpenseForm } from '@/components/operation/ExpenseForm';
import { UnavailableSource } from '@/components/operation/UnavailableSource';

export default function NewOperationScreen() {
  const { source } = useLocalSearchParams<{ source?: string }>();
  return source === 'savings' ? <UnavailableSource /> : <ExpenseForm />;
}
