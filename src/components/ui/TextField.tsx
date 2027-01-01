import { useId, useState, type ComponentRef, type Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { fieldProps } from '@/lib/fieldA11y';
import { radius, spacing } from '@/theme/layout';
import { useFontsLoaded } from '@/theme/fonts';
import { useTheme } from '@/theme/ThemeProvider';
import { textStyle } from '@/theme/typography';

import { AppText } from './AppText';
import { IconButton } from './IconButton';

const FRAME_HEIGHT = 54;
const BORDER = 1.5;
const FOCUS_BORDER = 2;
const EYE_SIZE = 22;
// Значок 22 стоит по центру области 44, до её края ещё 11.
const EYE_INSET = 11;

type TextFieldProps = Pick<
  TextInputProps,
  'keyboardType' | 'autoComplete' | 'returnKeyType' | 'onSubmitEditing' | 'maxLength'
> & {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  hint?: string;
  /** Показывается вместо hint. */
  error?: string;
  /** Пароль с кнопкой показа. */
  secure?: boolean;
  disabled?: boolean;
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

export function TextField({
  label,
  hint,
  error,
  secure = false,
  disabled = false,
  autoComplete,
  onBlur,
  ...input
}: TextFieldProps) {
  const { colors } = useTheme();
  const fontsLoaded = useFontsLoaded();
  const messageId = useId();
  const [hasFocus, setHasFocus] = useState(false);
  const [shown, setShown] = useState(false);

  const focused = hasFocus && !disabled;
  const borderWidth = focused ? FOCUS_BORDER : BORDER;
  const border = disabled ? 'line' : error ? 'danger' : focused ? 'primary' : 'field-line';
  // Отступ отсчитывается от внешнего края: текст не сдвигается, когда граница толще.
  const inset = spacing['space-16'] - borderWidth;
  const verbatim = secure || autoComplete === 'username' || autoComplete === 'email';

  return (
    <View style={styles.field}>
      {/* Имя есть у самого поля, второй раз читать его не нужно. */}
      <AppText variant="captionStrong" color="ink-2" aria-hidden>
        {label}
      </AppText>
      <View>
        <View
          style={[
            styles.frame,
            {
              borderWidth,
              borderColor: colors[border],
              backgroundColor: colors[disabled ? 'surface-2' : 'surface'],
            },
          ]}
        >
          <TextInput
            {...input}
            {...fieldProps({ label, hint, error, messageId })}
            aria-disabled={disabled}
            editable={!disabled}
            autoComplete={autoComplete}
            autoCapitalize={verbatim ? 'none' : undefined}
            autoCorrect={verbatim ? false : undefined}
            secureTextEntry={secure && !shown}
            placeholderTextColor={colors['ink-3']}
            onFocus={() => setHasFocus(true)}
            onBlur={() => {
              setHasFocus(false);
              onBlur?.();
            }}
            style={[
              textStyle('bodyText', fontsLoaded),
              styles.input,
              {
                color: colors[disabled ? 'ink-3' : 'ink'],
                paddingLeft: inset,
                paddingRight: secure ? 0 : inset,
              },
            ]}
          />
          {secure ? (
            <View style={{ marginRight: inset - EYE_INSET }}>
              <IconButton
                icon={shown ? 'eye-slash' : 'eye'}
                accessibilityLabel={shown ? 'Скрыть пароль' : 'Показать пароль'}
                color="ink-3"
                size={EYE_SIZE}
                disabled={disabled}
                onPress={() => setShown(!shown)}
              />
            </View>
          ) : null}
        </View>
        {/* Область стоит в разметке всегда: появление её самой браузеры не объявляют. */}
        <View aria-live="polite" style={error ? styles.message : undefined}>
          {error ? (
            <AppText variant="caption" color="danger" id={messageId}>
              {error}
            </AppText>
          ) : null}
        </View>
        {hint && !error ? (
          <View style={styles.message}>
            <AppText variant="caption" color="ink-3" id={messageId}>
              {hint}
            </AppText>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: spacing['space-8'],
  },
  frame: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: FRAME_HEIGHT,
    borderRadius: radius['r-control'],
  },
  input: {
    flex: 1,
    // В вебе у input есть своя ширина, без этого он вытолкнет глаз за рамку.
    minWidth: 0,
    alignSelf: 'stretch',
    paddingVertical: 0,
    // Фокус показывает рамка.
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  message: {
    marginTop: spacing['space-8'],
  },
});
