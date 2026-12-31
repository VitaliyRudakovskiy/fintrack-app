import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { palettes } from '@/theme/colors';
import { spacing } from '@/theme/layout';

import type { DemoSection } from './types';

const OWN_COLOR = '#C2553A';

function Sample({ initial }: { initial: string | null }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <ColorPicker value={value} onChange={setValue} />
      <AppText variant="caption">{`Выбран: ${value}`}</AppText>
    </>
  );
}

function ColorPickerDemo() {
  return (
    <View style={styles.list}>
      <Sample initial={palettes.light['cat-cafe']} />
      <AppText variant="headline">Текущего нет среди восьми</AppText>
      <Sample initial={OWN_COLOR} />
      <AppText variant="headline">Ничего не выбрано</AppText>
      <Sample initial={null} />
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing['space-12'],
  },
});

const section: DemoSection = {
  id: 'color-picker',
  title: 'ColorPicker',
  Component: ColorPickerDemo,
};
export default section;
