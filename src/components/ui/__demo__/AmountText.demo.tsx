import { useState, type ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { AmountText } from '@/components/ui/AmountText';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import type { DemoSection } from './types';

const VARIANTS: ComponentProps<typeof AmountText>['variant'][] = [
  'amountInput',
  'amountHero',
  'titleLarge',
  'amountRow',
  'amountSmall',
  'body',
];

const INPUT = '999999999,99';
const NARROW_WIDTH = 160;

function AmountTextDemo() {
  const { colors } = useTheme();
  const [length, setLength] = useState(4);

  return (
    <View style={styles.list}>
      <AppText variant="headline">Ввод</AppText>
      <View style={[styles.personal, { backgroundColor: colors.personal }]}>
        <AmountText
          text={INPUT.slice(0, length)}
          variant="amountInput"
          color="on-personal"
          align="center"
        />
      </View>
      <View style={styles.buttons}>
        <Button
          title="Короче"
          size="small"
          variant="soft"
          onPress={() => setLength(Math.max(0, length - 1))}
        />
        <Button
          title="Длиннее"
          size="small"
          variant="soft"
          onPress={() => setLength(Math.min(INPUT.length, length + 1))}
        />
      </View>

      {VARIANTS.map((variant) => (
        <View key={variant} style={styles.group}>
          <AppText variant="caption" color="ink-3">
            {variant}
          </AppText>
          <AmountText cents={128450} variant={variant} />
          <AmountText cents={-999999999} variant={variant} />
          <AmountText cents={-4270} variant={variant} color="danger" />
          <AmountText cents={0} variant={variant} />
        </View>
      ))}

      <AppText variant="headline">Со знаком</AppText>
      <AmountText cents={210000} sign variant="amountRow" color="income" />

      <AppText variant="headline">Узкое место</AppText>
      <View style={[styles.narrow, { borderColor: colors.line }]}>
        <AmountText cents={-999999999} variant="amountRow" align="right" />
        <AmountText cents={128450} variant="amountRow" align="right" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing['space-12'],
  },
  group: {
    gap: spacing['space-4'],
  },
  buttons: {
    flexDirection: 'row',
    gap: spacing['space-8'],
  },
  personal: {
    // Сумме остаётся ширина экрана без полей, как на «Новый расход».
    marginHorizontal: -spacing['space-20'],
    padding: spacing['space-20'],
    borderRadius: radius['r-sheet'],
  },
  narrow: {
    width: NARROW_WIDTH,
    borderWidth: StyleSheet.hairlineWidth,
  },
});

const section: DemoSection = { id: 'amount-text', title: 'AmountText', Component: AmountTextDemo };
export default section;
