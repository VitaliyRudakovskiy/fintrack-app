import { useLocalSearchParams } from 'expo-router';

import { OperationForm } from '@/components/operation/OperationForm';
import { UnavailableSource } from '@/components/operation/UnavailableSource';

export default function NewOperationScreen() {
  const { source, type } = useLocalSearchParams<{ source?: string; type?: string }>();
  return source === 'savings' ? <UnavailableSource /> : <OperationForm type={type} />;
}
