import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Calendar } from '@/components/ui/Calendar';
import type { ISODate } from '@/lib/dates';
import { radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import type { DemoSection } from './types';

const EXAMPLES: readonly {
  title: string;
  initial: ISODate;
  minDate?: ISODate;
  maxDate?: ISODate;
}[] = [
  { title: 'До 30 декабря', initial: '2026-12-30', maxDate: '2026-12-30' },
  {
    title: 'С 10 по 20 ноября',
    initial: '2026-11-15',
    minDate: '2026-11-10',
    maxDate: '2026-11-20',
  },
  { title: 'Без границ', initial: '2027-02-01' },
];

function CalendarDemo() {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [dates, setDates] = useState(EXAMPLES.map(({ initial }) => initial));

  const calendar = (index: number) => (
    <Calendar
      value={dates[index]}
      minDate={EXAMPLES[index].minDate}
      maxDate={EXAMPLES[index].maxDate}
      onChange={(date) => setDates(dates.map((item, at) => (at === index ? date : item)))}
    />
  );

  return (
    <View style={styles.list}>
      <Button title="В панели" size="small" variant="soft" onPress={() => setOpen(true)} />
      {EXAMPLES.map(({ title }, index) => (
        <View key={title} style={[styles.panel, { backgroundColor: colors.surface }]}>
          <View style={styles.title}>
            <AppText variant="body">{`${title}: ${dates[index]}`}</AppText>
          </View>
          {calendar(index)}
        </View>
      ))}
      <BottomSheet visible={open} onClose={() => setOpen(false)} title="Когда">
        {calendar(0)}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing['space-12'],
  },
  panel: {
    paddingVertical: spacing['space-12'],
    borderRadius: radius['r-control'],
  },
  title: {
    paddingHorizontal: spacing['space-12'],
  },
});

const section: DemoSection = { id: 'calendar', title: 'Calendar', Component: CalendarDemo };
export default section;
