import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { useFontsLoaded } from '@/theme/fonts';
import { opacity, radius, touchTarget } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';
import { textStyle } from '@/theme/typography';

import { framedFieldStyle } from './gestureStyle';
import { Icon } from './Icon';

const LABEL = 'Заметка';
const ICON_SIZE = 20;
const PADDING = 14;
const GAP = 10;
const FOCUS_BORDER = 2;
// Отступы считаются от внешнего края, а поле лежит внутри рамки.
const INSET = PADDING - FOCUS_BORDER;

type NoteInputProps = Pick<TextInputProps, 'onFocus' | 'onBlur'> & {
  value: string;
  onChangeText: (text: string) => void;
  disabled?: boolean;
};

/** Заметка в одну строку. Ширину задаёт родитель. */
export function NoteInput({
  value,
  onChangeText,
  onFocus,
  onBlur,
  disabled = false,
}: NoteInputProps) {
  const { colors } = useTheme();
  const fontsLoaded = useFontsLoaded();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);

  // Запрет ввода сам фокус не снимает, и клавиатура осталась бы открытой.
  useEffect(() => {
    if (disabled) input.current?.blur();
  }, [disabled]);

  return (
    <View
      style={[
        styles.frame,
        {
          backgroundColor: colors['surface-2'],
          borderColor: focused ? colors.primary : 'transparent',
        },
        disabled && styles.disabled,
      ]}
    >
      {/* Поле занимает всю рамку: нажатие на значок тоже ставит в него курсор. */}
      <TextInput
        ref={input}
        value={value}
        onChangeText={onChangeText}
        editable={!disabled}
        aria-disabled={disabled}
        aria-label={LABEL}
        placeholder={LABEL}
        placeholderTextColor={colors['ink-3']}
        returnKeyType="done"
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[
          textStyle('bodyText', fontsLoaded),
          styles.input,
          framedFieldStyle,
          { color: colors.ink },
        ]}
      />
      <View style={styles.icon}>
        <Icon name="note-pencil" size={ICON_SIZE} color="ink-3" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    flex: 1,
    minWidth: 0,
    minHeight: touchTarget,
    // Рамка есть всегда, чтобы текст не сдвигался при фокусе.
    borderWidth: FOCUS_BORDER,
    borderRadius: radius['r-control'],
  },
  input: {
    flexGrow: 1,
    minWidth: 0,
    paddingVertical: 0,
    paddingLeft: INSET + ICON_SIZE + GAP,
    paddingRight: INSET,
    // Фокус показывает рамка.
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  icon: {
    position: 'absolute',
    left: INSET,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  disabled: {
    opacity: opacity.disabled,
  },
});
