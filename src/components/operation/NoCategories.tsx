import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { TransactionType } from '@/api/categories';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { spacing } from '@/theme/layout';

/** Без категории операцию не записать: блок стоит вместо плиток. */
export function NoCategories({ type }: { type: TransactionType }) {
  return (
    <View style={styles.block}>
      <View style={styles.texts}>
        <AppText variant="amountSmall" accessibilityRole="header">
          Сначала нужна категория
        </AppText>
        <AppText variant="bodyText" color="ink-2">
          Сумма сохранится, вы сразу вернётесь сюда.
        </AppText>
      </View>
      <View style={styles.actions}>
        <View style={styles.action}>
          <Button
            title="Создать"
            variant="soft"
            size="small"
            fullWidth
            onPress={() => router.navigate(`/categories/new?type=${type}`)}
          />
        </View>
        <View style={styles.action}>
          <Button
            title="Готовый набор"
            variant="soft"
            size="small"
            fullWidth
            onPress={() => router.navigate('/categories/presets')}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: 10,
    paddingBottom: spacing['space-8'],
  },
  texts: {
    gap: 2,
  },
  actions: {
    flexDirection: 'row',
    // При крупном шрифте кнопки встают одна под другой.
    flexWrap: 'wrap',
    gap: 10,
  },
  action: {
    flexGrow: 1,
    flexBasis: 140,
  },
});
