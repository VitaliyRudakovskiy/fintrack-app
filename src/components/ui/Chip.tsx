import {
  Children,
  isValidElement,
  useEffect,
  useRef,
  type ComponentRef,
  type ReactNode,
} from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { selectionProps } from '@/lib/a11y';
import type { ColorName } from '@/theme/colors';
import { opacity, radius, spacing, touchTarget } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { dragScrollStyle, useDragScroll } from './useDragScroll';

const PADDING = 14;
const GAP = 6;
const GAP_BETWEEN = spacing['space-8'];
const LABEL_MAX_WIDTH = 220;
const LEFT_ICON_SIZE = 20;
const CARET_SIZE = 14;

const TONES = {
  primary: { background: 'primary', text: 'on-primary' },
  savings: { background: 'savings', text: 'on-savings' },
  goal: { background: 'goal', text: 'on-goal' },
} as const satisfies Record<string, { background: ColorName; text: ColorName }>;

type ChipProps = {
  label: string;
  onPress: () => void;
  selected?: boolean;
  /** Цвет выбранного чипа. */
  tone?: keyof typeof TONES;
  leftIcon?: IconName;
  showCaret?: boolean;
  disabled?: boolean;
};

export function Chip({
  label,
  onPress,
  selected = false,
  tone = 'primary',
  leftIcon,
  showCaret = false,
  disabled = false,
}: ChipProps) {
  const { colors } = useTheme();
  const { background, text } = selected
    ? TONES[tone]
    : ({ background: 'surface-2', text: disabled ? 'ink-3' : 'ink' } as const);

  return (
    <Pressable
      accessibilityRole="button"
      aria-label={label}
      {...selectionProps(selected)}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: colors[background] },
        pressed && styles.pressed,
        selected && disabled && styles.disabled,
      ]}
    >
      {leftIcon ? <Icon name={leftIcon} size={LEFT_ICON_SIZE} color={text} /> : null}
      <View style={styles.label}>
        <AppText variant="labelStrong" color={text} numberOfLines={1}>
          {label}
        </AppText>
      </View>
      {showCaret ? <Icon name="caret-down" size={CARET_SIZE} color={text} /> : null}
    </Pressable>
  );
}

type Reveal = {
  /** Нынешнее смещение ряда. */
  current: number;
  /** Ширина видимой части. */
  viewport: number;
  start: number;
  end: number;
  /** Сколько оставить между чипом и краем экрана. */
  inset: number;
};

/** Смещение ряда, при котором отрезок виден целиком; если он уже виден, нынешнее. */
export function revealOffset({ current, viewport, start, end, inset }: Reveal): number {
  const largest = start - inset;
  const smallest = end + inset - viewport;
  return Math.max(0, Math.min(Math.max(current, smallest), largest));
}

const isSelected = (child: ReactNode) =>
  isValidElement<{ selected?: boolean }>(child) && child.props.selected === true;

const keyOf = (item: ReactNode, index: number) =>
  String((isValidElement(item) && item.key) || index);

/** Ставится во всю ширину экрана: поля по бокам у ряда свои. */
export function ChipRow({ children }: { children: ReactNode }) {
  const row = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  const viewport = useRef(0);
  const widths = useRef(new Map<string, number>());
  const revealed = useRef(false);

  useDragScroll(row);

  const items = Children.toArray(children);
  const selected = items.findIndex(isSelected);

  /**
   * Место считается по ширинам чипов до выбранного. Координата из onLayout устаревает:
   * когда чип только сдвинулся, а размер прежний, браузер о нём не сообщает.
   */
  const selectedCell = () => {
    if (selected === -1) return null;
    let end = spacing['space-20'] - GAP_BETWEEN;
    let start = end;
    for (const [index, item] of items.slice(0, selected + 1).entries()) {
      const width = widths.current.get(keyOf(item, index));
      if (width === undefined) return null;
      start = end + GAP_BETWEEN;
      end = start + width;
    }
    return { start, end };
  };

  const reveal = () => {
    if (revealed.current || viewport.current === 0) return;
    const cell = selectedCell();
    if (!cell) return;
    revealed.current = true;
    const x = revealOffset({
      ...cell,
      current: offset.current,
      viewport: viewport.current,
      inset: spacing['space-20'],
    });
    if (x !== offset.current) row.current?.scrollTo({ x, animated: false });
  };

  // Выбор может прийти позже размеров, вместе с данными.
  useEffect(() => {
    const keys = new Set(items.map(keyOf));
    for (const key of widths.current.keys()) {
      if (!keys.has(key)) widths.current.delete(key);
    }
    reveal();
  });

  return (
    <ScrollView
      ref={row}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      scrollEventThrottle={16}
      onScroll={({ nativeEvent }) => {
        offset.current = nativeEvent.contentOffset.x;
      }}
      onLayout={({ nativeEvent }) => {
        viewport.current = nativeEvent.layout.width;
        reveal();
      }}
      style={[styles.row, dragScrollStyle]}
      contentContainerStyle={styles.rowContent}
    >
      {items.map((item, index) => (
        <View
          key={keyOf(item, index)}
          onLayout={({ nativeEvent }) => {
            widths.current.set(keyOf(item, index), nativeEvent.layout.width);
            reveal();
          }}
        >
          {item}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: GAP,
    minHeight: touchTarget,
    paddingHorizontal: PADDING,
    borderRadius: radius['r-control'],
  },
  label: {
    flexShrink: 1,
    maxWidth: LABEL_MAX_WIDTH,
  },
  pressed: {
    opacity: opacity.pressed,
  },
  disabled: {
    opacity: opacity.disabled,
  },
  row: {
    // У ScrollView flexGrow 1: в колонке ряд занял бы всю высоту.
    flexGrow: 0,
    flexShrink: 0,
  },
  rowContent: {
    gap: GAP_BETWEEN,
    paddingHorizontal: spacing['space-20'],
    // Иначе прокрутка срежет обводку фокуса.
    paddingVertical: spacing['space-4'],
  },
});
