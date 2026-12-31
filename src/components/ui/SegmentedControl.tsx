import { Pressable, StyleSheet, View } from 'react-native';

import { spaceKeyProps } from '@/lib/spaceKey';
import type { ColorName } from '@/theme/colors';
import { opacity, radius, spacing, touchTarget } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';

const TRACK_HEIGHT = 48;
const TRACK_PADDING = 2;
const TAB_RADIUS = 12;
const PERSONAL_TAB_WIDTH = 92;

const VARIANTS = {
  surface: { track: 'surface-2', tab: 'surface', selectedText: 'ink', text: 'ink-2' },
  personal: {
    track: 'personal-tint',
    tab: 'on-personal',
    selectedText: 'personal',
    text: 'on-personal',
  },
} as const satisfies Record<string, Record<string, ColorName>>;

type Option<T extends string> = { value: T; label: string };

type SegmentedControlProps<T extends string> = {
  options: readonly [Option<T>, Option<T>];
  value: T;
  onChange: (value: T) => void;
  /** personal: для зелёного слоя, по ширине содержимого. */
  variant?: keyof typeof VARIANTS;
  disabled?: boolean;
};

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  variant = 'surface',
  disabled = false,
}: SegmentedControlProps<T>) {
  const { colors } = useTheme();
  const look = VARIANTS[variant];

  return (
    <View
      role="tablist"
      style={[
        styles.track,
        variant === 'personal' && styles.byContent,
        { backgroundColor: colors[look.track] },
        disabled && styles.disabled,
      ]}
    >
      {options.map((option) => {
        const selected = option.value === value;
        const select = () => {
          if (!selected) onChange(option.value);
        };
        return (
          <Pressable
            key={option.value}
            role="tab"
            aria-selected={selected}
            disabled={disabled}
            onPress={select}
            {...(disabled ? undefined : spaceKeyProps(select))}
            style={({ pressed }) => [
              styles.tab,
              variant === 'personal' ? styles.personalTab : styles.surfaceTab,
              selected && { backgroundColor: colors[look.tab] },
              pressed && !selected && styles.pressed,
            ]}
          >
            <AppText
              variant={selected ? 'labelStrong' : 'label'}
              color={selected ? look.selectedText : look.text}
              align="center"
            >
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    minHeight: TRACK_HEIGHT,
    padding: TRACK_PADDING,
    borderRadius: radius['r-control'],
  },
  byContent: {
    alignSelf: 'center',
    maxWidth: '100%',
  },
  tab: {
    minHeight: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing['space-8'],
    borderRadius: TAB_RADIUS,
  },
  surfaceTab: {
    flex: 1,
  },
  personalTab: {
    flexShrink: 1,
    minWidth: PERSONAL_TAB_WIDTH,
  },
  pressed: {
    opacity: opacity.pressed,
  },
  disabled: {
    opacity: opacity.disabled,
  },
});
