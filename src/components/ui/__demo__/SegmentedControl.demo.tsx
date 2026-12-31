import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import type { DemoSection } from './types';

const LISTS = [
  { value: 'expense', label: 'Расходы' },
  { value: 'income', label: 'Доходы' },
] as const;

const TYPES = [
  { value: 'expense', label: 'Расход' },
  { value: 'income', label: 'Доход' },
] as const;

const noop = () => {};

function SegmentedControlDemo() {
  const { colors } = useTheme();
  const [list, setList] = useState<'expense' | 'income'>('expense');
  const [type, setType] = useState<'expense' | 'income'>('expense');

  return (
    <View style={styles.list}>
      <AppText variant="headline">Переключаются</AppText>
      <SegmentedControl options={LISTS} value={list} onChange={setList} />
      <View style={[styles.personal, { backgroundColor: colors.personal }]}>
        <SegmentedControl options={TYPES} value={type} variant="personal" onChange={setType} />
      </View>

      <AppText variant="headline">Состояния</AppText>
      <SegmentedControl options={LISTS} value="expense" onChange={noop} />
      <SegmentedControl options={LISTS} value="income" onChange={noop} />
      <SegmentedControl options={LISTS} value="expense" disabled onChange={noop} />
      <View style={[styles.personal, { backgroundColor: colors.personal }]}>
        <SegmentedControl options={TYPES} value="expense" variant="personal" onChange={noop} />
        <SegmentedControl options={TYPES} value="income" variant="personal" onChange={noop} />
        <SegmentedControl
          options={TYPES}
          value="expense"
          variant="personal"
          disabled
          onChange={noop}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing['space-12'],
  },
  personal: {
    gap: spacing['space-12'],
    padding: spacing['space-4'],
    borderRadius: radius['r-tile'],
  },
});

const section: DemoSection = {
  id: 'segmented-control',
  title: 'SegmentedControl',
  Component: SegmentedControlDemo,
};
export default section;
