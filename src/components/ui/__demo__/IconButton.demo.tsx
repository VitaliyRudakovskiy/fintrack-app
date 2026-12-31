import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { IconButton } from '@/components/ui/IconButton';
import { radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import type { DemoSection } from './types';

function IconButtonDemo() {
  const { colors } = useTheme();
  const [presses, setPresses] = useState(0);
  const onPress = () => setPresses((count) => count + 1);

  return (
    <View style={styles.list}>
      <AppText variant="caption">{`Нажатий: ${presses}`}</AppText>
      <View style={styles.row}>
        <IconButton icon="caret-left" accessibilityLabel="Назад" onPress={onPress} />
        <AppText variant="body">Назад</AppText>
      </View>
      <View style={styles.row}>
        <View style={[styles.personal, { backgroundColor: colors.personal }]}>
          <IconButton
            icon="x"
            accessibilityLabel="Закрыть"
            color="on-personal"
            onPress={onPress}
          />
        </View>
        <AppText variant="body">Закрыть</AppText>
      </View>
      <View style={styles.row}>
        <IconButton icon="plus" accessibilityLabel="Добавить" onPress={onPress} />
        <AppText variant="body">Добавить</AppText>
      </View>
      <View style={styles.row}>
        <IconButton
          icon="plus"
          accessibilityLabel="Добавить, неактивная"
          disabled
          onPress={onPress}
        />
        <AppText variant="body">Неактивная</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing['space-12'],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-12'],
  },
  personal: {
    borderRadius: radius['r-control'],
  },
});

const section: DemoSection = { id: 'icon-button', title: 'IconButton', Component: IconButtonDemo };
export default section;
