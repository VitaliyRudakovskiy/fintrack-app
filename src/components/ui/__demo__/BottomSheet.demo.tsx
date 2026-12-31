import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { spacing } from '@/theme/layout';

import type { DemoSection } from './types';

type Kind = 'short' | 'footer' | 'long';

const lines = (count: number, text: string) =>
  Array.from({ length: count }, (_, index) => (
    <AppText key={index} variant="body">{`${text} ${index + 1}`}</AppText>
  ));

function BottomSheetDemo() {
  const [open, setOpen] = useState<Kind | null>(null);
  const close = () => setOpen(null);

  return (
    <View style={styles.list}>
      <Button title="Короткая" size="small" variant="soft" onPress={() => setOpen('short')} />
      <Button title="С кнопками" size="small" variant="soft" onPress={() => setOpen('footer')} />
      <Button title="Длинная" size="small" variant="soft" onPress={() => setOpen('long')} />
      {/* По фону видно, что страница под панелью не прокручивается. */}
      {lines(30, 'Строка страницы')}

      <BottomSheet visible={open === 'short'} onClose={close} title="Откуда списать">
        <AppText variant="caption" color="ink-3">
          Трата из копилки не меняет ваш баланс.
        </AppText>
      </BottomSheet>

      <BottomSheet
        visible={open === 'footer'}
        onClose={close}
        title="Фильтры"
        footer={
          <View style={styles.buttons}>
            <View style={styles.button}>
              <Button title="Сбросить" variant="soft" fullWidth onPress={close} />
            </View>
            <View style={styles.button}>
              <Button title="Показать" fullWidth onPress={close} />
            </View>
          </View>
        }
      >
        <View style={styles.list}>{lines(4, 'Фильтр')}</View>
      </BottomSheet>

      <BottomSheet
        visible={open === 'long'}
        onClose={close}
        title="Категория"
        footer={<Button title="Новая категория" variant="soft" fullWidth onPress={close} />}
      >
        <View style={styles.list}>{lines(30, 'Категория')}</View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing['space-12'],
  },
  buttons: {
    flexDirection: 'row',
    gap: spacing['space-8'],
  },
  button: {
    flex: 1,
  },
});

const section: DemoSection = {
  id: 'bottom-sheet',
  title: 'BottomSheet',
  Component: BottomSheetDemo,
};
export default section;
