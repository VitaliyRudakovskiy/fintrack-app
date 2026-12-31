import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Chip, ChipRow } from '@/components/ui/Chip';
import { spacing } from '@/theme/layout';

import type { DemoSection } from './types';

const TARGETS = ['Копилка', 'Ноутбук', 'Отпуск', 'Ремонт'];
const LONG_NAME = 'Поездка на море всей семьёй следующим летом';

function Targets({ initial, names = TARGETS }: { initial: string; names?: string[] }) {
  const [selected, setSelected] = useState(initial);
  return (
    <View style={styles.wide}>
      <ChipRow>
        {names.map((name) => (
          <Chip
            key={name}
            label={name}
            tone={name === 'Копилка' ? 'savings' : 'goal'}
            selected={name === selected}
            onPress={() => setSelected(name)}
          />
        ))}
      </ChipRow>
    </View>
  );
}

function ChipDemo() {
  const [on, setOn] = useState(true);
  const toggle = () => setOn(!on);

  return (
    <View style={styles.list}>
      <AppText variant="headline">Фильтр</AppText>
      <Chip label="Категория" showCaret selected={!on} onPress={toggle} />
      <Chip label="Категория" showCaret selected={on} onPress={toggle} />
      <Chip label="Сегодня" leftIcon="calendar-blank" onPress={toggle} />

      <AppText variant="headline">Куда</AppText>
      <Targets initial="Копилка" />

      <AppText variant="headline">Выбран последний</AppText>
      <Targets initial="Ремонт" />

      <AppText variant="headline">Длинное название</AppText>
      <Targets initial="Копилка" names={['Копилка', LONG_NAME, 'Отпуск']} />

      <AppText variant="headline">Неактивные</AppText>
      <Chip label="Категория" showCaret disabled onPress={toggle} />
      <Chip label="Категория" showCaret selected disabled onPress={toggle} />
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing['space-12'],
  },
  // Ряд стоит во всю ширину экрана, поля витрины ему мешают.
  wide: {
    marginHorizontal: -spacing['space-20'],
  },
});

const section: DemoSection = { id: 'chip', title: 'Chip', Component: ChipDemo };
export default section;
