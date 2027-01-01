import { useIsFocused } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { radius, spacing, touchTarget } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';
import { containedScrollStyle, dragAreaStyle } from './gestureStyle';
import { IconButton } from './IconButton';
import { useCloseOnBack } from './useCloseOnBack';
import { usePan } from './usePan';

const MAX_WIDTH = 480;
const MAX_HEIGHT = 0.9;
const GAP = 14;
const BOTTOM_PADDING = 34;
// Крестик 24 стоит по центру области 44, до её края ещё 10.
const CLOSE_INSET = 10;

const OPEN = { duration: 250, easing: Easing.bezier(0.32, 0.72, 0, 1) };
const CLOSE = { duration: 200, easing: Easing.bezier(0.23, 1, 0.32, 1) };
const RETURN = { duration: 300, dampingRatio: 1 };

const DRAG_START = 4;
const CLOSE_DISTANCE = 80;
const CLOSE_VELOCITY = 0.5;

type BottomSheetProps = {
  /** После false панель ещё уезжает: содержимое не менять и не убирать до конца закрытия. */
  visible: boolean;
  /** Просьба закрыть, в том числе при уходе с экрана: панель уходит, когда visible станет false. */
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Остаётся внизу, когда содержимое прокручивается. */
  footer?: ReactNode;
};

export function BottomSheet(props: BottomSheetProps) {
  const [mounted, setMounted] = useState(props.visible);
  if (props.visible && !mounted) setMounted(true);

  return mounted ? <Sheet {...props} setMounted={setMounted} /> : null;
}

function Sheet({
  visible,
  onClose,
  title,
  children,
  footer,
  setMounted,
}: BottomSheetProps & { setMounted: (mounted: boolean) => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const focused = useIsFocused();

  // Вкладка остаётся смонтированной, и панель висела бы над другим разделом.
  useEffect(() => {
    if (!focused && visible) onClose();
  }, [focused, visible, onClose]);

  /** 0: панель за нижним краем, 1: открыта. */
  const progress = useSharedValue(reduced ? 1 : 0);
  const drag = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      drag.set(withSpring(0, RETURN));
      progress.set(withTiming(1, OPEN));
      return;
    }
    // Панель уходит с места, где её отпустили.
    cancelAnimation(drag);
    progress.set(
      withTiming(0, CLOSE, (finished) => {
        'worklet';
        if (finished) scheduleOnRN(setMounted, false);
      }),
    );
  }, [visible, drag, progress, setMounted]);

  const scrimStyle = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const panelStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: `${(1 - progress.get()) * 100}%` }, { translateY: drag.get() }],
  }));

  const close = () => {
    if (visible) onClose();
  };
  useCloseOnBack(visible, close);

  const { panHandlers, wasDragged } = usePan({
    shouldStart: ({ dx, dy }) => visible && dy > DRAG_START && dy > Math.abs(dx),
    onMove: ({ dy }) => drag.set(Math.max(0, dy)),
    onEnd: (gesture) => {
      drag.set(withSpring(0, RETURN));
      if (
        gesture &&
        (gesture.dy > CLOSE_DISTANCE || (gesture.dy > 0 && gesture.vy > CLOSE_VELOCITY))
      ) {
        close();
      }
    },
  });

  return (
    <Modal transparent animationType="none" aria-label={title} onRequestClose={close}>
      <View style={[styles.root, { pointerEvents: visible ? 'auto' : 'none' }]}>
        {/* Не Pressable: он забрал бы себе первый фокус окна. */}
        <Animated.View
          testID="sheet-scrim"
          aria-hidden
          onStartShouldSetResponder={() => true}
          onResponderRelease={close}
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }, scrimStyle]}
        />
        <Animated.View
          testID="sheet-panel"
          style={[
            styles.panel,
            {
              maxHeight: height * MAX_HEIGHT,
              paddingBottom: Math.max(insets.bottom, BOTTOM_PADDING),
              backgroundColor: colors.surface,
            },
            panelStyle,
          ]}
        >
          <View testID="sheet-header" {...panHandlers} style={[styles.header, dragAreaStyle]}>
            {/* Первый фокус в вебе: на крестике удержанный Enter сразу закрыл бы панель. */}
            <View testID="sheet-title" tabIndex={-1} style={styles.title}>
              <AppText variant="title" accessibilityRole="header">
                {title}
              </AppText>
            </View>
            <IconButton
              icon="x"
              accessibilityLabel="Закрыть"
              onPress={() => {
                if (!wasDragged()) close();
              }}
            />
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={[styles.scroll, containedScrollStyle]}
            contentContainerStyle={styles.sides}
          >
            {children}
          </ScrollView>
          {footer ? <View style={styles.sides}>{footer}</View> : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  panel: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: MAX_WIDTH,
    gap: GAP,
    paddingTop: GAP,
    borderTopLeftRadius: radius['r-sheet'],
    borderTopRightRadius: radius['r-sheet'],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touchTarget,
    paddingLeft: spacing['space-20'],
    paddingRight: CLOSE_INSET,
  },
  title: {
    flex: 1,
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  // Поля у содержимого, а не у панели: иначе прокрутка срежет обводку фокуса.
  sides: {
    paddingHorizontal: spacing['space-20'],
  },
});
