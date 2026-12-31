import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import type { DemoSection } from './types';

const KINDS = [
  { value: 'expense', label: 'Расход' },
  { value: 'income', label: 'Доход' },
] as const;

function ScreenHeaderDemo() {
  const { colors } = useTheme();
  const [kind, setKind] = useState<(typeof KINDS)[number]['value']>('expense');
  const [calls, setCalls] = useState(0);
  const count = () => setCalls(calls + 1);
  const surface = { backgroundColor: colors.surface };

  return (
    <View style={styles.list}>
      {/* Единственный пример с настоящим возвратом: он уводит с этой страницы. */}
      <View style={surface}>
        <ScreenHeader
          title="Категории"
          rightIcon="plus"
          rightLabel="Добавить"
          onRightPress={count}
        />
      </View>
      <View style={surface}>
        <ScreenHeader left="close" title="Новая категория" onLeftPress={count} />
      </View>
      <View style={surface}>
        <ScreenHeader left="close" leftDisabled title="Отправка" onLeftPress={count} />
      </View>
      <View style={surface}>
        <ScreenHeader
          left="none"
          title="Без кнопки слева"
          rightIcon="plus"
          rightLabel="Добавить"
          onRightPress={count}
        />
      </View>
      <View style={surface}>
        <ScreenHeader left="none" title="Без кнопок" />
      </View>
      <View style={surface}>
        <ScreenHeader
          title="Очень длинный заголовок экрана, который не помещается"
          onLeftPress={count}
        />
      </View>
      <View style={{ backgroundColor: colors.personal }}>
        <ScreenHeader left="close" color="on-personal" onLeftPress={count}>
          <SegmentedControl variant="personal" options={KINDS} value={kind} onChange={setKind} />
        </ScreenHeader>
      </View>
      <View style={{ backgroundColor: colors.savings }}>
        <ScreenHeader left="close" title="Из копилки" color="on-savings" onLeftPress={count} />
      </View>
      <View style={{ backgroundColor: colors.goal }}>
        <ScreenHeader color="on-goal" largeTitle="Велопоход" onLeftPress={count} />
      </View>
      <View style={styles.sides}>
        <AppText variant="body">{`Нажато раз: ${calls}`}</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing['space-12'],
    // Во всю ширину экрана, как на настоящих экранах.
    marginHorizontal: -spacing['space-20'],
  },
  sides: {
    paddingHorizontal: spacing['space-20'],
  },
});

const section: DemoSection = {
  id: 'screen-header',
  title: 'ScreenHeader',
  Component: ScreenHeaderDemo,
};
export default section;
