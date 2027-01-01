import { useLocalSearchParams } from 'expo-router';

import { OperationForm } from '@/components/operation/OperationForm';

export default function NewOperationScreen() {
  const { source, type } = useLocalSearchParams<{ source?: string; type?: string }>();
  return <OperationForm source={source} type={type} />;
}
