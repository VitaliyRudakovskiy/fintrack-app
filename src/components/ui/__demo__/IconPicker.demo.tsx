import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { categoryIconNames } from '@/components/ui/Icon';
import { IconPicker } from '@/components/ui/IconPicker';
import { palettes } from '@/theme/colors';
import { spacing } from '@/theme/layout';

import type { DemoSection } from './types';

const ICONS = categoryIconNames.slice(0, 18);

function Sample({ initial, color }: { initial: string | null; color: string | null }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <IconPicker icons={ICONS} value={value} color={color} onChange={setValue} />
      <AppText variant="caption">{`Выбран: ${value}`}</AppText>
    </>
  );
}

function IconPickerDemo() {
  return (
    <View style={styles.list}>
      <Sample initial="paw-print" color={palettes.light['cat-cafe']} />
      <AppText variant="headline">Текущего нет в списке</AppText>
      <Sample initial="briefcase" color={palettes.light['cat-move']} />
      <AppText variant="headline">Без цвета</AppText>
      <Sample initial="gift" color={null} />
      <AppText variant="headline">Ничего не выбрано</AppText>
      <Sample initial={null} color={null} />
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing['space-12'],
  },
});

const section: DemoSection = { id: 'icon-picker', title: 'IconPicker', Component: IconPickerDemo };
export default section;
