import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Icon } from '@/components/ui/Icon';
import { opacity, radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import type { FirstStep } from './stepsLeft';

const HEIGHT = 76;
const PADDING = 14;
const TILE = 48;
const ICON = 22;
const CARET = 18;
/** Вместе с полем слоя ставит заголовок на место «Последних операций». */
const TOP = 10;

const STEPS = {
  openingBalance: {
    icon: 'wallet',
    title: 'Внести остаток',
    hint: 'Сколько денег у вас сейчас',
    path: '/opening-balance',
  },
  categories: {
    icon: 'squares-four',
    title: 'Выбрать категории',
    hint: 'Без них нельзя записать расход',
    path: '/categories/presets',
  },
} as const;

export function FirstSteps({ steps }: { steps: readonly FirstStep[] }) {
  return (
    <View style={styles.block}>
      <AppText variant="title" accessibilityRole="header">
        С чего начать
      </AppText>
      {steps.map((step) => (
        <Step key={step} {...STEPS[step]} />
      ))}
    </View>
  );
}

function Step({ icon, title, hint, path }: (typeof STEPS)[FirstStep]) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      aria-label={`${title}, ${hint}`}
      onPress={() => router.navigate(path)}
      style={({ pressed }) => [
        styles.step,
        { backgroundColor: colors['surface-2'] },
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.tile, { backgroundColor: colors.primary }]}>
        <Icon name={icon} size={ICON} color="on-primary" />
      </View>
      <View style={styles.texts}>
        <AppText variant="headline">{title}</AppText>
        <AppText variant="caption" color="ink-3">
          {hint}
        </AppText>
      </View>
      <Icon name="caret-right" size={CARET} color="ink-3" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: spacing['space-12'],
    paddingTop: TOP,
    paddingBottom: spacing['space-12'],
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-12'],
    minHeight: HEIGHT,
    padding: PADDING,
    borderRadius: radius['r-tile'],
  },
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    width: TILE,
    height: TILE,
    borderRadius: radius['r-control'],
  },
  texts: {
    flex: 1,
    minWidth: 0,
  },
  pressed: {
    opacity: opacity.pressed,
  },
});
