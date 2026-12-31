import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spaceKeyProps } from '@/lib/spaceKey';
import { opacity, radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { keypadStyle } from './keypadStyle';

const BORDER = 1;
const PADDING_TOP = 1;
const PADDING_SIDES = 6;
const ITEMS_HEIGHT = 58;
const ICON_GAP = 3;
const ADD_WIDTH = 58;
const ADD_HEIGHT = 46;
const PREVIEW_ICON = 40;

/** Высота меню без нижнего выреза экрана. */
export const TAB_BAR_HEIGHT = BORDER + PADDING_TOP + ITEMS_HEIGHT;

const TABS = {
  home: { label: 'Главная', icon: 'house' },
  ops: { label: 'Операции', icon: 'list-bullets' },
  save: { label: 'Накопления', icon: 'coins' },
  report: { label: 'Отчёт', icon: 'chart-bar' },
} as const satisfies Record<string, { label: string; icon: IconName }>;

export type TabKey = keyof typeof TABS;

type TabBarProps = {
  active: TabKey;
  /** Вызывается и для уже активного пункта. */
  onSelect: (key: TabKey) => void;
  onAdd: () => void;
};

export function TabBar({ active, onSelect, onAdd }: TabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [held, setHeld] = useState<TabKey | null>(null);

  const tab = (key: TabKey) => (
    <Tab
      key={key}
      tab={key}
      selected={key === active}
      onSelect={() => onSelect(key)}
      onHold={() => setHeld(key)}
      onRelease={() => setHeld(null)}
    />
  );

  return (
    <View style={keypadStyle}>
      {held ? <Preview tab={held} /> : null}
      <View
        testID="tab-bar"
        role="tablist"
        style={[
          styles.bar,
          {
            paddingBottom: insets.bottom,
            backgroundColor: colors.surface,
            borderTopColor: colors.line,
          },
        ]}
      >
        {tab('home')}
        {tab('ops')}
        <View style={styles.item}>
          <Pressable
            accessibilityRole="button"
            aria-label="Записать операцию"
            onPress={onAdd}
            style={({ pressed }) => [
              styles.add,
              { backgroundColor: colors.primary },
              pressed && styles.pressed,
            ]}
          >
            <Icon name="plus" color="on-primary" weight="bold" />
          </Pressable>
        </View>
        {tab('save')}
        {tab('report')}
      </View>
    </View>
  );
}

type TabProps = {
  tab: TabKey;
  selected: boolean;
  onSelect: () => void;
  onHold: () => void;
  onRelease: () => void;
};

function Tab({ tab, selected, onSelect, onHold, onRelease }: TabProps) {
  const { label, icon } = TABS[tab];
  const color = selected ? 'primary' : 'ink-3';

  return (
    <Pressable
      role="tab"
      aria-label={label}
      aria-selected={selected}
      onPress={onSelect}
      onLongPress={onHold}
      onPressOut={onRelease}
      {...spaceKeyProps(onSelect)}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
    >
      <Icon name={icon} color={color} filled={selected} />
      {/* Подпись не растёт вместе со шрифтом: крупно её показывает долгое нажатие. */}
      <AppText
        variant={selected ? 'tab' : 'tabIdle'}
        color={color}
        align="center"
        numberOfLines={1}
        maxScale={1}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

function Preview({ tab }: { tab: TabKey }) {
  const { colors } = useTheme();
  const { label, icon } = TABS[tab];

  return (
    <View testID="tab-preview" aria-hidden style={styles.previewArea}>
      <View style={[styles.preview, { backgroundColor: colors.snack }]}>
        <Icon name={icon} size={PREVIEW_ICON} color="on-snack" />
        <AppText variant="title" color="on-snack" align="center">
          {label}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: BORDER,
    paddingTop: PADDING_TOP,
    paddingHorizontal: PADDING_SIDES,
  },
  item: {
    flex: 1,
    height: ITEMS_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: ICON_GAP,
  },
  add: {
    width: ADD_WIDTH,
    height: ADD_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius['r-button'],
  },
  pressed: {
    opacity: opacity.pressed,
  },
  previewArea: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: '100%',
    alignItems: 'center',
    paddingHorizontal: spacing['space-20'],
    paddingBottom: spacing['space-12'],
    pointerEvents: 'none',
  },
  preview: {
    maxWidth: '100%',
    alignItems: 'center',
    gap: spacing['space-8'],
    paddingHorizontal: spacing['space-24'],
    paddingVertical: spacing['space-16'],
    borderRadius: radius['r-button'],
  },
});
