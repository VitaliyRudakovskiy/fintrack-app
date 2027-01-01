import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { radius, touchTarget } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

const GAP = 10;
const PADDING_HORIZONTAL = 14;
const PADDING_VERTICAL = 6;

type WakingNoticeProps = {
  visible: boolean;
  /** Отступы вокруг сообщения: пока его нет, места оно не занимает. */
  style?: StyleProp<ViewStyle>;
};

/**
 * Бесплатный сервер засыпает: первый ответ приходит не сразу.
 * Область стоит в разметке всегда: диктор объявляет только то, что в ней изменилось.
 */
export function WakingNotice({ visible, style }: WakingNoticeProps) {
  const { colors } = useTheme();
  return (
    <View role="status" aria-live="polite" style={visible && style}>
      {visible ? (
        <View style={[styles.notice, { backgroundColor: colors['surface-2'] }]}>
          <ActivityIndicator color={colors['ink-2']} />
          <View style={styles.text}>
            <AppText variant="captionBold">Сервер запускается, это займёт до минуты</AppText>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GAP,
    minHeight: touchTarget,
    paddingHorizontal: PADDING_HORIZONTAL,
    paddingVertical: PADDING_VERTICAL,
    borderRadius: radius['r-control'],
  },
  text: {
    flex: 1,
    minWidth: 0,
  },
});
