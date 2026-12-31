import {
  useEffect,
  useImperativeHandle,
  useRef,
  type ComponentProps,
  type ComponentRef,
} from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { INDICATOR_REST, INDICATOR_SIZE, indicatorShift } from './pullToRefresh';
import { usePullToRefresh } from './usePullToRefresh';

const RETURN = { duration: 300, dampingRatio: 1 };
const LEAVE = { duration: 200, easing: Easing.bezier(0.23, 1, 0.32, 1) };

type ScrollNode = ComponentRef<typeof ScrollView>;

type RefreshScrollViewProps = Omit<ComponentProps<typeof ScrollView>, 'refreshControl'> & {
  refreshing?: boolean;
  /** Без него жеста обновления нет. */
  onRefresh?: () => void;
};

/** RefreshControl в react-native-web пустой, поэтому жест и индикатор свои. */
export function RefreshScrollView({
  refreshing = false,
  onRefresh,
  style,
  ref,
  ...rest
}: RefreshScrollViewProps) {
  const { colors } = useTheme();
  const scroll = useRef<ScrollNode>(null);
  useImperativeHandle(ref, () => scroll.current as ScrollNode, []);

  const shift = useSharedValue(0);

  useEffect(() => {
    shift.set(refreshing ? withSpring(INDICATOR_REST, RETURN) : withTiming(0, LEAVE));
  }, [refreshing, shift]);

  usePullToRefresh(scroll as unknown as Parameters<typeof usePullToRefresh>[0], {
    refreshing,
    onRefresh,
    onMove: (distance) => shift.set(indicatorShift(distance)),
    onEnd: () => shift.set(withSpring(refreshing ? INDICATOR_REST : 0, RETURN)),
  });

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, shift.get() / INDICATOR_REST),
    transform: [{ translateY: shift.get() - INDICATOR_SIZE }],
  }));

  return (
    <View style={[styles.frame, style]}>
      <ScrollView {...rest} ref={scroll} style={scrollStyle} />
      {onRefresh ? (
        <Animated.View
          testID="refresh-indicator"
          aria-hidden
          style={[
            styles.indicator,
            { backgroundColor: colors.surface, borderColor: colors.line },
            indicatorStyle,
          ]}
        >
          <ActivityIndicator
            animating={refreshing}
            hidesWhenStopped={false}
            color={colors.primary}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

const scrollStyle: object = {
  flex: 1,
  // Место под полосу занято всегда: иначе её появление меняет ширину содержимого.
  scrollbarGutter: 'stable',
  overscrollBehaviorY: 'contain',
  // Поле в фокусе не прижимается к краю вплотную: видна его рамка.
  scrollPaddingBlock: spacing['space-8'],
};

const styles = StyleSheet.create({
  frame: {
    flexGrow: 1,
    flexShrink: 1,
    overflow: 'hidden',
  },
  indicator: {
    position: 'absolute',
    top: 0,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    width: INDICATOR_SIZE,
    height: INDICATOR_SIZE,
    borderWidth: 1,
    borderRadius: INDICATOR_SIZE / 2,
    pointerEvents: 'none',
  },
});
