import { useState, type ComponentProps } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { TransactionRow } from '@/components/ui/TransactionRow';
import { palettes } from '@/theme/colors';
import { spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import type { DemoSection } from './types';

type Row = ComponentProps<typeof TransactionRow>;

// Цвета приходят из API светлыми, поэтому и здесь берутся из светлой палитры.
const { light } = palettes;

const ANNA = { authorName: 'Анна', authorColor: '#8A3B5C' };
const MAXIM = { authorName: 'Максим', authorColor: '#2B5F8A' };

const CAFE: Row = {
  ...MAXIM,
  categoryName: 'Кафе',
  icon: 'coffee',
  color: light['cat-cafe'],
  subtitle: 'Обед, сегодня',
  amountCents: 1840,
  type: 'expense',
};

const HOME: Row[] = [
  CAFE,
  {
    ...ANNA,
    categoryName: 'Транспорт',
    icon: 'taxi',
    color: light['cat-move'],
    subtitle: 'Такси, сегодня',
    amountCents: 1200,
    type: 'expense',
  },
  {
    ...MAXIM,
    categoryName: 'Продукты',
    icon: 'shopping-cart',
    color: light['cat-food'],
    subtitle: 'Гиппо, вчера',
    amountCents: 9635,
    type: 'expense',
  },
  {
    ...ANNA,
    categoryName: 'Здоровье',
    icon: 'first-aid-kit',
    color: light['cat-health'],
    subtitle: 'Аптека, вчера',
    amountCents: 2790,
    type: 'expense',
  },
];

const SALARY: Row = {
  ...ANNA,
  categoryName: 'Зарплата',
  icon: 'briefcase',
  color: light['cat-food'],
  subtitle: 'Аванс',
  amountCents: 210000,
  type: 'income',
};

const LONG: Row = {
  ...CAFE,
  categoryName: 'Очень длинное название категории расходов',
  subtitle: 'Очень длинная заметка об этой покупке, вчера',
  amountCents: 999999999,
};

function TransactionRowDemo() {
  const { colors } = useTheme();
  const [calls, setCalls] = useState(0);

  return (
    <ScrollView
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={styles.list}
    >
      {HOME.map((row) => (
        <TransactionRow key={row.categoryName} {...row} />
      ))}

      <AppText variant="headline">Доход, без подписи, длинные</AppText>
      <TransactionRow {...SALARY} />
      <TransactionRow {...CAFE} subtitle={undefined} />
      <TransactionRow {...LONG} />

      <AppText variant="headline">Без значка и цвета, без автора</AppText>
      <TransactionRow {...CAFE} categoryName="Другое" icon={null} color={null} />
      <TransactionRow {...CAFE} authorName="" />

      <AppText variant="headline">{`Нажимаемые, нажато раз: ${calls}`}</AppText>
      <TransactionRow {...CAFE} onPress={() => setCalls(calls + 1)} />
      <TransactionRow {...LONG} onPress={() => setCalls(calls + 1)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: {
    padding: spacing['space-20'],
  },
});

const section: DemoSection = {
  id: 'transaction-row',
  title: 'TransactionRow',
  Component: TransactionRowDemo,
  layout: 'full',
};
export default section;
