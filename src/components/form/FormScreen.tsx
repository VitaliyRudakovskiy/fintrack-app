import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { spacing } from '@/theme/layout';

const FOOTER_GAP = 10;

type FormScreenProps = {
  title: string;
  /** Запрос идёт: крестик не нажимается, на кнопке индикатор. */
  busy: boolean;
  error: Pick<ComponentProps<typeof ErrorBanner>, 'message' | 'icon'> | null;
  submitLabel: string;
  submitDisabled: boolean;
  /** Не нажимается, но остаётся в фокусе: сразу после нажатия его нельзя терять. */
  submitBlocked?: boolean;
  onSubmit: () => void;
  children: ReactNode;
};

/** Не денежная форма: поля прокручиваются, ошибка и кнопка всегда на виду. */
export function FormScreen({
  title,
  busy,
  error,
  submitLabel,
  submitDisabled,
  submitBlocked,
  onSubmit,
  children,
}: FormScreenProps) {
  return (
    <Screen
      scroll
      footer={
        <View style={styles.footer}>
          {error ? <ErrorBanner {...error} /> : null}
          <Button
            title={submitLabel}
            fullWidth
            loading={busy}
            disabled={submitDisabled && !busy}
            blocked={submitBlocked}
            onPress={onSubmit}
          />
        </View>
      }
    >
      <ScreenHeader left="close" title={title} leftDisabled={busy} />
      <View style={styles.content}>{children}</View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: {
    gap: FOOTER_GAP,
  },
  content: {
    paddingBottom: spacing['space-16'],
    paddingHorizontal: spacing['space-20'],
  },
});
