import { useEffect } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';

import { opacity, radius, touchTarget } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';
import { Icon } from './Icon';

const ICON_SIZE = 22;
const GAP = 10;
const PADDING_HORIZONTAL = 14;
const PADDING_VERTICAL = 6;

type ErrorBannerProps = {
  message: string;
  icon?: 'warning-circle' | 'wifi-slash';
  /** Кнопка появляется, если заданы и подпись, и onAction. */
  actionLabel?: string;
  onAction?: () => void;
};

export function ErrorBanner({
  message,
  icon = 'warning-circle',
  actionLabel,
  onAction,
}: ErrorBannerProps) {
  const { colors } = useTheme();

  // В вебе вызов пустой: там текст объявляет role="alert".
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(message);
  }, [message]);

  return (
    <View role="alert" style={[styles.banner, { backgroundColor: colors['danger-soft'] }]}>
      <Icon name={icon} size={ICON_SIZE} color="danger" filled={icon === 'warning-circle'} />
      <View style={styles.message}>
        <AppText variant="captionBold" color="danger">
          {message}
        </AppText>
      </View>
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          aria-label={actionLabel}
          onPress={onAction}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <AppText variant="labelStrong" color="danger" align="right">
            {actionLabel}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GAP,
    minHeight: touchTarget,
    paddingHorizontal: PADDING_HORIZONTAL,
    paddingVertical: PADDING_VERTICAL,
    borderRadius: radius['r-control'],
  },
  message: {
    flex: 1,
    minWidth: 0,
  },
  action: {
    flexShrink: 0,
    minWidth: touchTarget,
    maxWidth: '50%',
    minHeight: touchTarget,
    // Область 44 заходит на поля баннера, и он остаётся высотой 44.
    marginVertical: -PADDING_VERTICAL,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  pressed: {
    opacity: opacity.pressed,
  },
});
