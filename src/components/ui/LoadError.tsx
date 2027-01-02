import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import type { ColorName } from '@/theme/colors';
import { spacing } from '@/theme/layout';

import { AppText } from './AppText';
import { Button, type ButtonVariant } from './Button';
import { ErrorBanner } from './ErrorBanner';
import { Icon, type IconColor } from './Icon';

const MESSAGE = 'Не удалось загрузить';
const RETRY = 'Повторить';

const ICON_SIZE = 40;
const SIDES = 40;

/** Слой, на котором стоит screen. */
const TONES = {
  surface: { icon: 'ink-3', text: 'ink', button: 'soft' },
  goal: { icon: 'on-goal-2', text: 'on-goal', button: 'goalSoft' },
} as const satisfies Record<string, { icon: IconColor; text: ColorName; button: ButtonVariant }>;

type LoadErrorProps = {
  onRetry: () => void;
  retrying?: boolean;
} & (
  | {
      /** Вместо содержимого. */
      variant: 'screen';
      tone?: keyof typeof TONES;
    }
  /** Полоса над прежними данными, одинаковая на любом слое. */
  | { variant: 'inline'; tone?: never }
);

export function LoadError({
  variant,
  tone = 'surface',
  onRetry,
  retrying = false,
}: LoadErrorProps) {
  if (variant === 'screen') return <ScreenError {...{ tone, onRetry, retrying }} />;

  return (
    <ErrorBanner
      message={MESSAGE}
      actionLabel={RETRY}
      onAction={onRetry}
      actionLoading={retrying}
    />
  );
}

type ScreenErrorProps = { tone: keyof typeof TONES; onRetry: () => void; retrying: boolean };

function ScreenError({ tone, onRetry, retrying }: ScreenErrorProps) {
  const { icon, text, button } = TONES[tone];

  // В вебе вызов пустой: там текст объявляет role="alert".
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(MESSAGE);
  }, []);

  return (
    <View style={styles.container}>
      <Icon name="warning-circle" size={ICON_SIZE} color={icon} />
      <View role="alert">
        <AppText variant="headline" color={text} align="center">
          {MESSAGE}
        </AppText>
      </View>
      <View style={styles.action}>
        <Button title={RETRY} variant={button} size="small" loading={retrying} onPress={onRetry} />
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
