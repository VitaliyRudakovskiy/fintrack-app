import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme/layout';

import { AppText } from './AppText';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';

const ICON_SIZE = 40;
// Текст уже заголовка: так строки переносятся как в макете.
const MESSAGE_WIDTH = 280;

type EmptyStateProps = {
  icon: IconName;
  title: string;
  message?: string;
  /** Кнопка появляется, если заданы и подпись, и onAction. */
  actionLabel?: string;
  onAction?: () => void;
};

/** Пустой список: занимает свободную высоту родителя и стоит по центру. */
export function EmptyState({ icon, title, message, actionLabel, onAction }: EmptyStateProps) {
  return (
    <View style={styles.container}>
      <Icon name={icon} size={ICON_SIZE} color="ink-3" />
      <AppText variant="amountSmall" align="center" accessibilityRole="header">
        {title}
      </AppText>
      {message ? (
        <View style={styles.message}>
          <AppText variant="bodyText" color="ink-2" align="center">
            {message}
          </AppText>
        </View>
      ) : null}
      {actionLabel && onAction ? (
        <View style={styles.action}>
          <Button title={actionLabel} variant="soft" size="small" onPress={onAction} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing['space-12'],
    // Шире нельзя: заголовок «За эти даты ничего не нашлось» на 390 стоит в одну строку.
    paddingHorizontal: spacing['space-8'],
  },
  message: {
    maxWidth: MESSAGE_WIDTH,
  },
  // Кнопка прижата к началу своего родителя, поэтому ему нужна ширина по содержимому.
  action: {
    maxWidth: '100%',
  },
});
