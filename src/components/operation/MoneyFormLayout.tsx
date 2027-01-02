import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { NumericKeypad } from '@/components/ui/NumericKeypad';
import { RefreshScrollView } from '@/components/ui/RefreshScrollView';
import { Screen } from '@/components/ui/Screen';
import type { ColorName } from '@/theme/colors';
import { spacing } from '@/theme/layout';

import type { EntryLayout } from './useEntryLayout';
import { useSpokenAmount } from './useSpokenAmount';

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
  /** Без неё раскладка обычная на любом экране. */
  layout?: EntryLayout;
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
  layout,
}: MoneyFormLayoutProps) {
  const compact = layout !== undefined && layout.variant !== 'regular';
  const scrolled = layout?.variant === 'scroll';
  const sayAmount = useSpokenAmount();
  const keys = keypad ? (
    <NumericKeypad
      {...keypad}
      onChange={(text) => {
        keypad.onChange(text);
        sayAmount(text);
      }}
      size={compact ? 'compact' : 'regular'}
    />
  ) : null;
  const middle = <View style={[styles.content, compact && styles.compact]}>{children}</View>;

  return (
    <Screen
      topColor={topColor}
      footer={
        <View style={[styles.footer, layout && !layout.ready && styles.hidden]}>
          {scrolled ? null : keys}
          <Button {...button} fullWidth />
        </View>
      }
    >
      <View
        // Новый вариант измеряется заново, даже если какой-то размер у них совпал.
        key={layout?.variant}
        testID="entry-area"
        style={[styles.area, layout && !layout.ready && styles.hidden]}
      >
        {scrolled ? null : top}
        <View
          testID="entry-middle"
          style={styles.middle}
          onLayout={(event) => layout?.onArea(event.nativeEvent.layout.height)}
        >
          <RefreshScrollView
            style={styles.middle}
            onContentSizeChange={(_width, height) => layout?.onContent(height)}
            keyboardShouldPersistTaps="handled"
          >
            {scrolled ? (
              <>
                {top}
                {middle}
                <View style={styles.keys}>{keys}</View>
              </>
            ) : (
              middle
            )}
          </RefreshScrollView>
          {error ? <View style={styles.error}>{error}</View> : null}
          {banner ? (
            <View style={styles.error}>
              <ErrorBanner {...banner} />
            </View>
          ) : null}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  area: {
    flex: 1,
  },
  hidden: {
    opacity: 0,
  },
  middle: {
    flex: 1,
    minHeight: 0,
  },
  content: {
    paddingTop: 14,
    paddingBottom: spacing['space-8'],
    paddingHorizontal: spacing['space-20'],
  },
  compact: {
    paddingTop: 10,
  },
  keys: {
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
