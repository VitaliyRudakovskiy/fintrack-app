import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { spacing } from '@/theme/layout';

import type { useDeleteCategory } from './useDeleteCategory';

type DeleteCategoryProps = {
  deletion: ReturnType<typeof useDeleteCategory>;
  /** Форма отправляется. */
  disabled: boolean;
};

/** Кнопка удаления под полями; после отказа вместо неё причина. */
export function DeleteCategory({ deletion, disabled }: DeleteCategoryProps) {
  if (deletion.inUse) {
    return (
      <View style={styles.refusal}>
        <ErrorBanner message="Удалить нельзя: по категории были операции" />
        <AppText variant="caption" color="ink-3">
          Удалённые операции тоже считаются. Тип сменить нельзя, название, значок и цвет можно.
        </AppText>
      </View>
    );
  }
  return (
    <View style={styles.button}>
      <Button
        title="Удалить категорию"
        variant="danger"
        fullWidth
        disabled={disabled}
        onPress={deletion.ask}
      />
      <ConfirmDialog {...deletion.dialog} />
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    marginTop: spacing['space-24'],
  },
  refusal: {
    gap: spacing['space-16'],
    marginTop: spacing['space-16'],
  },
});
