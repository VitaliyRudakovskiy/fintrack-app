import { useLayoutEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { tapFeedback } from '@/lib/haptics';
import { applyKey, type MoneyKey } from '@/lib/money';
import { radius, touchTarget } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';
import { Icon } from './Icon';
import { keypadStyle } from './keypadStyle';
import { useKeypadKeyboard } from './useKeypadKeyboard';

const REGULAR_HEIGHT = 58;
const ERASE_ICON_SIZE = 26;
const KEY_MAX_SCALE = 1.3;
const DISABLED_OPACITY = 0.3;

const ROWS: readonly (readonly MoneyKey[])[] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  [',', '0', 'backspace'],
];

const LABELS: Partial<Record<MoneyKey, string>> = { ',': 'Запятая', backspace: 'Стереть' };

type NumericKeypadProps = {
  /** Текст в формате applyKey, без пробелов между тысячами. */
  value: string;
  /** Родитель обязан принять значение: следующая клавиша добавится уже к нему. */
  onChange: (next: string) => void;
  size?: 'regular' | 'compact';
  /** Передавать и при открытой поверх панели: в вебе клавиатура слушает всё окно. */
  disabled?: boolean;
};

export function NumericKeypad({
  value,
  onChange,
  size = 'regular',
  disabled = false,
}: NumericKeypadProps) {
  const { colors } = useTheme();

  // Второе нажатие может прийти раньше, чем родитель перерисует новое value.
  const latest = useRef(value);
  useLayoutEffect(() => {
    latest.current = value;
  });

  const change = (next: string) => {
    if (next === latest.current) return;
    latest.current = next;
    tapFeedback();
    onChange(next);
  };
  const press = (key: MoneyKey) => change(applyKey(latest.current, key));

  useKeypadKeyboard(press, disabled);

  return (
    <View style={[keypadStyle, disabled && styles.disabled]}>
      {ROWS.map((row) => (
        <View key={row[0]} style={styles.row}>
          {row.map((key) => (
            <Pressable
              key={key}
              accessibilityRole="button"
              aria-label={LABELS[key] ?? key}
              disabled={disabled}
              onPress={() => press(key)}
              onLongPress={key === 'backspace' ? () => change('') : undefined}
              style={({ pressed }) => [
                styles.key,
                size === 'regular' ? styles.regular : styles.compact,
                pressed && { backgroundColor: colors['surface-2'] },
              ]}
            >
              {key === 'backspace' ? (
                <Icon name="backspace" size={ERASE_ICON_SIZE} />
              ) : (
                <AppText variant="key" maxScale={KEY_MAX_SCALE}>
                  {key}
                </AppText>
              )}
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
  key: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius['r-control'],
  },
  regular: {
    minHeight: REGULAR_HEIGHT,
  },
  compact: {
    minHeight: touchTarget,
  },
  disabled: {
    opacity: DISABLED_OPACITY,
  },
});
