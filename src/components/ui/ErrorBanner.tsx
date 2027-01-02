import { useEffect } from 'react';
import { AccessibilityInfo, ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { blockedProps } from '@/lib/a11y';
import { speakAmounts } from '@/lib/money';
import { spokenTextProps } from '@/lib/spokenText';
import { opacity, radius, touchTarget } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';
import { Icon } from './Icon';

const ICON_SIZE = 22;
const GAP = 10;
const PADDING_HORIZONTAL = 14;
const PADDING_VERTICAL = 6;
/** Если тексту рядом с действием осталось бы меньше, действие уходит под него. */
const MESSAGE_MIN = 110;

type ErrorBannerProps = {
  message: string;
  icon?: 'warning-circle' | 'wifi-slash';
  /** Кнопка появляется, если заданы и подпись, и onAction. */
  actionLabel?: string;
  /** Подпись для диктора, если видимая не говорит, что откроется. */
  actionSpoken?: string;
  onAction?: () => void;
  /** Действие выполняется: вместо подписи индикатор, нажатия не проходят. */
  actionLoading?: boolean;
};

export function ErrorBanner({
  message,
  icon = 'warning-circle',
  actionLabel,
  actionSpoken = actionLabel,
  onAction,
  actionLoading = false,
}: ErrorBannerProps) {
  const { colors } = useTheme();

  // В вебе вызов пустой: там текст объявляет role="alert".
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(speakAmounts(message));
  }, [message]);

  return (
    <View role="alert" style={[styles.banner, { backgroundColor: colors['danger-soft'] }]}>
      <Icon name={icon} size={ICON_SIZE} color="danger" filled={icon === 'warning-circle'} />
      <View style={styles.message}>
        <AppText {...spokenTextProps(message)} variant="captionBold" color="danger">
          {message}
        </AppText>
      </View>
      {actionLabel && onAction ? (
        // Не disabled: у неактивной кнопки пропал бы фокус, пока действие выполняется.
        <Pressable
          accessibilityRole="button"
          aria-label={actionSpoken && speakAmounts(actionSpoken)}
          aria-busy={actionLoading}
          {...blockedProps(actionLoading)}
          onPress={actionLoading ? undefined : onAction}
          style={({ pressed }) => [styles.action, pressed && !actionLoading && styles.pressed]}
        >
          {/* Подпись остаётся в разметке и держит ширину. */}
          <View style={actionLoading && styles.hidden}>
            <AppText variant="labelStrong" color="danger" align="right">
              {actionLabel}
            </AppText>
          </View>
          {actionLoading ? (
            <View aria-hidden style={[StyleSheet.absoluteFill, styles.indicator]}>
              <ActivityIndicator color={colors.danger} />
            </View>
          ) : null}
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'center',
    alignItems: 'center',
    gap: GAP,
    minHeight: touchTarget,
    paddingHorizontal: PADDING_HORIZONTAL,
    paddingVertical: PADDING_VERTICAL,
    borderRadius: radius['r-control'],
  },
  message: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: MESSAGE_MIN,
    minWidth: 0,
  },
  action: {
    flexShrink: 0,
    minWidth: touchTarget,
    maxWidth: '100%',
    minHeight: touchTarget,
    marginLeft: 'auto',
    // Область 44 заходит на поля баннера, и он остаётся высотой 44.
    marginVertical: -PADDING_VERTICAL,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  pressed: {
    opacity: opacity.pressed,
  },
  hidden: {
    opacity: 0,
  },
  indicator: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
