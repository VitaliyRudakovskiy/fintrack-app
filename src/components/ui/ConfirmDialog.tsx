import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Modal, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFirstFocus } from '@/lib/firstFocus';
import { speakAmounts } from '@/lib/money';
import { spokenTextProps } from '@/lib/spokenText';
import { radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';
import { Button } from './Button';
import { ErrorBanner } from './ErrorBanner';
import { containedScrollStyle } from './gestureStyle';
import { useCloseOnBack } from './useCloseOnBack';

const WIDTH = 350;
const GAP = 10;
const SCREEN_MARGIN = spacing['space-20'];

type ConfirmDialogProps = {
  visible: boolean;
  title: string;
  /** Абзацы разделены пустой строкой: "\n\n". Пустой текст не рисуется. */
  message: string;
  confirmLabel: string;
  confirmVariant: 'danger' | 'primary';
  cancelLabel: string;
  /**
   * Второй раз не вызывается, пока первый не закончился. Конец: завершился промис,
   * loading вернулся в false, пришёл новый error или окно закрылось.
   * loading передавать и вместе с промисом: без него окно можно закрыть посреди действия.
   */
  onConfirm: () => void | Promise<unknown>;
  /** Кнопка отмены; при loading не вызывается. Без onDismiss ещё Escape и «Назад». */
  onCancel: () => void;
  /** Escape, «Назад» и нажатие на фон, когда вторая кнопка не отмена, а другое действие. */
  onDismiss?: () => void;
  /** «Назад» браузера сюда не доходит: экран под окном не даёт себя закрыть и сам решает, что делать. */
  screenHoldsBack?: boolean;
  loading?: boolean;
  error?: string | null;
};

/** Без onDismiss нажатие на фон окно не закрывает. */
export function ConfirmDialog({ visible, ...props }: ConfirmDialogProps) {
  return visible ? <Dialog {...props} /> : null;
}

function Dialog({
  title,
  message,
  confirmLabel,
  confirmVariant,
  cancelLabel,
  onConfirm,
  onCancel,
  onDismiss,
  screenHoldsBack = false,
  loading = false,
  error,
}: Omit<ConfirmDialogProps, 'visible'>) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const heading = useRef<ComponentRef<typeof View>>(null);

  // На кнопке подтверждения удержанный Enter сразу нажал бы её,
  // а сам браузер первой выбирает область прокрутки.
  const [shown, setShown] = useState(false);
  useFirstFocus(heading, shown);

  // Второе нажатие может прийти раньше, чем родитель перерисует loading.
  const running = useRef<object | null>(null);

  useEffect(() => {
    if (!loading) running.current = null;
  }, [loading]);

  useEffect(() => {
    if (error) running.current = null;
  }, [error]);

  const confirm = () => {
    if (loading || running.current) return;
    const result = onConfirm();
    const run = {};
    running.current = run;
    const finish = () => {
      if (running.current === run) running.current = null;
    };
    // Отказ показывает родитель через error.
    result?.then(finish, finish);
  };

  const cancel = () => {
    if (!loading) onCancel();
  };
  const dismiss = () => {
    if (!loading) (onDismiss ?? onCancel)();
  };
  useCloseOnBack(!screenHoldsBack, dismiss);

  return (
    <Modal
      transparent
      animationType="none"
      aria-label={speakAmounts(title)}
      onShow={() => setShown(true)}
      onRequestClose={dismiss}
    >
      <View style={[styles.root, { backgroundColor: colors.scrim }]}>
        {onDismiss ? (
          // Не Pressable: он забрал бы себе первый фокус окна.
          <View
            testID="dialog-scrim"
            aria-hidden
            onStartShouldSetResponder={() => true}
            onResponderRelease={dismiss}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        <View
          testID="dialog-window"
          style={[
            styles.window,
            {
              maxHeight: height - insets.top - insets.bottom - 2 * SCREEN_MARGIN,
              backgroundColor: colors.surface,
            },
          ]}
        >
          <ScrollView
            ref={scroll}
            // Ошибка стоит под текстом: у длинного она оказалась бы за краем.
            onContentSizeChange={() => {
              if (error) scroll.current?.scrollToEnd({ animated: false });
            }}
            style={[styles.scroll, containedScrollStyle]}
            contentContainerStyle={styles.text}
          >
            <View ref={heading} testID="dialog-title" tabIndex={-1} style={styles.title}>
              <AppText
                variant="amountSmall"
                accessibilityRole="header"
                aria-label={speakAmounts(title)}
              >
                {title}
              </AppText>
            </View>
            {message ? (
              <AppText {...spokenTextProps(message)} variant="bodyText" color="ink-2">
                {message}
              </AppText>
            ) : null}
            {error ? <ErrorBanner message={error} /> : null}
          </ScrollView>
          <View style={styles.buttons}>
            <Button
              title={confirmLabel}
              variant={confirmVariant}
              loading={loading}
              fullWidth
              onPress={confirm}
            />
            <Button
              title={cancelLabel}
              variant="soft"
              blocked={loading}
              fullWidth
              onPress={cancel}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SCREEN_MARGIN,
  },
  window: {
    width: '100%',
    maxWidth: WIDTH,
    gap: GAP,
    padding: spacing['space-20'],
    borderRadius: radius['r-sheet'],
  },
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  text: {
    gap: GAP,
  },
  title: {
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  buttons: {
    gap: GAP,
    paddingTop: spacing['space-8'],
  },
});
