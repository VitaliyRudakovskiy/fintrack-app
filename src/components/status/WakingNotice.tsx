import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { radius, touchTarget } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

/** Бесплатный сервер засыпает: первый ответ приходит не сразу. */
export function WakingNotice() {
  const { colors } = useTheme();
  return (
    <View
      role="status"
      aria-live="polite"
      style={[styles.notice, { backgroundColor: colors['surface-2'] }]}
    >
      <ActivityIndicator color={colors['ink-2']} />
      <View style={styles.text}>
        <AppText variant="captionBold">Сервер запускается, это займёт до минуты</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: touchTarget,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius['r-control'],
  },
  text: {
    flex: 1,
    minWidth: 0,
  },
});
