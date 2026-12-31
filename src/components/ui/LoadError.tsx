import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { spacing } from '@/theme/layout';

import { AppText } from './AppText';
import { Button } from './Button';
import { ErrorBanner } from './ErrorBanner';
import { Icon } from './Icon';

const MESSAGE = 'Не удалось загрузить';
const RETRY = 'Повторить';

const ICON_SIZE = 40;
const SIDES = 40;

type LoadErrorProps = {
  onRetry: () => void;
  retrying?: boolean;
  /** screen: вместо содержимого; inline: полоса над прежними данными. */
  variant: 'screen' | 'inline';
};

export function LoadError({ variant, onRetry, retrying = false }: LoadErrorProps) {
  if (variant === 'screen') return <ScreenError onRetry={onRetry} retrying={retrying} />;

  return (
    <ErrorBanner
      message={MESSAGE}
      actionLabel={RETRY}
      onAction={onRetry}
      actionLoading={retrying}
    />
  );
}

function ScreenError({ onRetry, retrying }: Required<Omit<LoadErrorProps, 'variant'>>) {
  // В вебе вызов пустой: там текст объявляет role="alert".
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(MESSAGE);
  }, []);

  return (
    <View style={styles.container}>
      <Icon name="warning-circle" size={ICON_SIZE} color="ink-3" />
      <View role="alert">
        <AppText variant="headline" align="center">
          {MESSAGE}
        </AppText>
      </View>
      <View style={styles.action}>
        <Button title={RETRY} variant="soft" size="small" loading={retrying} onPress={onRetry} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing['space-12'],
    paddingHorizontal: SIDES,
  },
  // Кнопка прижата к началу своего родителя, поэтому ему нужна ширина по содержимому.
  action: {
    maxWidth: '100%',
  },
});
