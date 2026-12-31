import { useState, type ComponentProps } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { BalanceChange } from '@/components/ui/BalanceChange';
import { LayerStack, MoneyLayer } from '@/components/ui/MoneyLayer';
import { spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import type { DemoSection } from './types';

type Props = ComponentProps<typeof BalanceChange>;

const MINE = { label: 'Мой баланс', tone: 'personal' } as const;
const SAVINGS = { label: 'Копилка', tone: 'savings' } as const;
const GOAL = { label: 'Ноутбук', tone: 'goal' } as const;

const MILLION = { fromCents: 100000000, toCents: 100000000 };
const NEGATIVE = { fromCents: -999999999, toCents: -999999999 };

function Inline(props: Omit<Props, 'variant'>) {
  return (
    <MoneyLayer tone={props.tone}>
      <View style={styles.inline}>
        <BalanceChange variant="inline" {...props} />
      </View>
    </MoneyLayer>
  );
}

function BalanceChangeDemo() {
  const { colors } = useTheme();
  const [calls, setCalls] = useState(0);
  const press = { onPress: () => setCalls(calls + 1), showCaret: true };

  return (
    <ScrollView
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={styles.list}
    >
      <LayerStack>
        <Inline {...MINE} fromCents={128450} toCents={124180} {...press} />
        <Inline {...MINE} fromCents={128450} toCents={124180} />
        <Inline {...MINE} fromCents={128450} />
        <Inline {...MINE} fromCents={null} {...press} />
        <Inline {...MINE} {...MILLION} {...press} />
        <Inline {...SAVINGS} label="Общая копилка" {...NEGATIVE} {...press} />
      </LayerStack>
      <View style={styles.sides}>
        <AppText variant="body">{`Нажато раз: ${calls}`}</AppText>

        <LayerStack roundedTop roundedBottom>
          <BalanceChange variant="layer" {...MINE} fromCents={124180} toCents={104180} />
          <BalanceChange variant="layer" {...SAVINGS} fromCents={345000} toCents={365000} />
        </LayerStack>

        <LayerStack roundedTop roundedBottom>
          <BalanceChange variant="layer" {...MINE} fromCents={124180} />
          <BalanceChange variant="layer" {...GOAL} fromCents={undefined} />
        </LayerStack>

        <LayerStack roundedTop roundedBottom>
          <BalanceChange variant="layer" {...MINE} fromCents={12345678} toCents={12325678} />
          <BalanceChange variant="layer" {...SAVINGS} {...MILLION} />
          <BalanceChange variant="layer" {...GOAL} {...NEGATIVE} {...press} />
        </LayerStack>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: {
    paddingBottom: spacing['space-20'],
  },
  inline: {
    paddingHorizontal: spacing['space-20'],
  },
  sides: {
    gap: spacing['space-12'],
    padding: spacing['space-20'],
  },
});

const section: DemoSection = {
  id: 'balance-change',
  title: 'BalanceChange',
  Component: BalanceChangeDemo,
  layout: 'full',
};
export default section;
