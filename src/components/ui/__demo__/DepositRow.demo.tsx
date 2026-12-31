import { useState, type ComponentProps } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { DepositRow } from '@/components/ui/DepositRow';
import { spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import type { DemoSection } from './types';

type Row = ComponentProps<typeof DepositRow>;

const MINE: Row = {
  authorName: 'Анна',
  authorColor: '#8A3B5C',
  isMe: true,
  dateLabel: '28 декабря',
  amountCents: 10000,
};

const THEIRS: Row = {
  authorName: 'Максим',
  authorColor: '#2B5F8A',
  isMe: false,
  dateLabel: '5 декабря',
  amountCents: 40000,
};

const LONG: Row = {
  ...THEIRS,
  authorName: 'Александра-Виктория Константинопольская',
  note: 'С зарплаты и немного от продажи старого ноутбука',
  amountCents: 999999999,
};

function DepositRowDemo() {
  const { colors } = useTheme();
  const [calls, setCalls] = useState(0);
  const count = () => setCalls(calls + 1);

  return (
    <ScrollView
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={styles.list}
    >
      <DepositRow {...MINE} onPress={count} />
      <DepositRow {...THEIRS} onPress={count} />
      <DepositRow {...MINE} note="С зарплаты" onPress={count} />
      <DepositRow {...LONG} onPress={count} />
      <AppText variant="body">{`Нажато раз: ${calls}`}</AppText>

      <AppText variant="headline">Без нажатия</AppText>
      <DepositRow {...MINE} />
      <DepositRow {...THEIRS} note="С премии" />
      <DepositRow {...LONG} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: {
    padding: spacing['space-20'],
  },
});

const section: DemoSection = {
  id: 'deposit-row',
  title: 'DepositRow',
  Component: DepositRowDemo,
  layout: 'full',
};
export default section;
