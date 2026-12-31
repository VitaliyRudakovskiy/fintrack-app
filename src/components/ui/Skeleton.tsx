import { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import type { ColorName } from '@/theme/colors';
import { radius as radii, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

const ROW_GAP = 16;
const DIM = 0.5;
const PULSE = { duration: 800, easing: Easing.inOut(Easing.quad) };

/** Слой, на котором лежит блок. */
const TONES = {
  surface: 'surface-2',
  personal: 'personal-tint',
  savings: 'savings-tint',
  goal: 'goal-tint',
} as const satisfies Record<string, ColorName>;

export type SkeletonTone = keyof typeof TONES;

/** Вместо блоков озвучивается одна подпись. */
const SPOKEN = { accessible: true, role: 'progressbar', 'aria-label': 'Загрузка' } as const;

function usePulse() {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reduced) return;
    opacity.set(withRepeat(withTiming(DIM, PULSE), -1, true));
    return () => cancelAnimation(opacity);
  }, [reduced, opacity]);

  return useAnimatedStyle(() => ({ opacity: opacity.get() }));
}

type SkeletonProps = {
  width?: DimensionValue;
  height: number;
  radius?: number;
  tone?: SkeletonTone;
};

/** Место одного текста или картинки. Для группы строк SkeletonRows: он озвучивается один раз. */
export function Skeleton({
  width = '100%',
  height,
  radius = spacing['space-8'],
  tone = 'surface',
}: SkeletonProps) {
  const { colors } = useTheme();
  const pulse = usePulse();

  return (
    <Animated.View
      {...SPOKEN}
      style={[
        { width, height, borderRadius: radius, backgroundColor: colors[TONES[tone]] },
        pulse,
      ]}
    />
  );
}

type SkeletonRowsProps = {
  count: number;
  /** Высота настоящей строки: 64 у операции, 56 у списка. */
  rowHeight: number;
  tone?: SkeletonTone;
};

export function SkeletonRows({ count, rowHeight, tone = 'surface' }: SkeletonRowsProps) {
  const { colors } = useTheme();
  const pulse = usePulse();

  return (
    <Animated.View {...SPOKEN} style={pulse}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={[styles.row, { height: rowHeight }]}>
          <View
            style={[
              styles.block,
              { height: rowHeight - ROW_GAP, backgroundColor: colors[TONES[tone]] },
            ]}
          />
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    justifyContent: 'center',
  },
  block: {
    borderRadius: radii['r-control'],
  },
});
