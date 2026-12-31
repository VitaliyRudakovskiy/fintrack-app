import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { spacing } from '@/theme/layout';

import type { DemoSection } from './types';

function ErrorBannerDemo() {
  const [calls, setCalls] = useState(0);
  const count = () => setCalls(calls + 1);

  return (
    <View style={styles.list}>
      <ErrorBanner message="Неверный логин или пароль" />
      <ErrorBanner
        message="Не хватает 150,00"
        actionLabel={'Взять 3\u00A0450,00'}
        onAction={count}
      />
      <ErrorBanner icon="wifi-slash" message="Нет ответа. Повтор не спишет деньги дважды." />
      <ErrorBanner
        message="В копилке не хватает 150,00, чтобы записать этот расход целиком"
        actionLabel={'Взять 3\u00A0450,00'}
        onAction={count}
      />
      <AppText variant="body">{`Нажато раз: ${calls}`}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing['space-12'],
  },
});

const section: DemoSection = {
  id: 'error-banner',
  title: 'ErrorBanner',
  Component: ErrorBannerDemo,
};
export default section;
