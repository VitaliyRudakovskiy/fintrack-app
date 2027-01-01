import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { NumericKeypad } from '@/components/ui/NumericKeypad';
import { RefreshScrollView } from '@/components/ui/RefreshScrollView';
import { Screen } from '@/components/ui/Screen';
import type { ColorName } from '@/theme/colors';
import { spacing } from '@/theme/layout';

type MoneyFormLayoutProps = {
  topColor?: ColorName;
  /** Шапка и сумма, всегда на виду. */
  top: ReactNode;
  children: ReactNode;
  /** Стоит внизу середины и сжимает её: клавиатура и кнопка не сдвигаются. */
  error?: ReactNode;
  banner?: ComponentProps<typeof ErrorBanner> | null;
  /** Без неё под формой открыта системная клавиатура. */
  keypad?: ComponentProps<typeof NumericKeypad>;
  button: Pick<ComponentProps<typeof Button>, 'title' | 'onPress' | 'disabled' | 'loading'>;
};

/** Денежная форма: сверху сумма, середина прокручивается, снизу клавиатура и кнопка. */
export function MoneyFormLayout({
  topColor,
  top,
  children,
  error,
  banner,
  keypad,
  button,
}: MoneyFormLayoutProps) {
  return (
    <Screen
      topColor={topColor}
      footer={
        <View style={styles.footer}>
          {keypad ? <NumericKeypad {...keypad} /> : null}
          <Button {...button} fullWidth />
        </View>
      }
    >
      {top}
      <RefreshScrollView
        style={styles.middle}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </RefreshScrollView>
      {error ? <View style={styles.error}>{error}</View> : null}
      {banner ? (
        <View style={styles.error}>
          <ErrorBanner {...banner} />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  middle: {
    flex: 1,
    minHeight: 0,
  },
  content: {
    paddingTop: 14,
    paddingBottom: spacing['space-8'],
    paddingHorizontal: spacing['space-20'],
  },
  error: {
    paddingTop: spacing['space-8'],
    paddingHorizontal: spacing['space-20'],
  },
  footer: {
    gap: spacing['space-8'],
  },
});
