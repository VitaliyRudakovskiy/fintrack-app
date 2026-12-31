import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { selectionProps } from '@/lib/a11y';
import {
  formatFullDate,
  formatMonthYear,
  monthGrid,
  monthOf,
  monthRange,
  shiftMonth,
  type ISODate,
  type Month,
} from '@/lib/dates';
import { opacity, spacing, touchTarget } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';
import { IconButton } from './IconButton';

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

const WEEKDAY_HEIGHT = 32;
const ROW_HEIGHT = 46;
/** Больше число не помещается в круг. */
const MAX_SCALE = 1.3;

type CalendarProps = {
  value: ISODate;
  onChange: (date: ISODate) => void;
  /** Последний доступный день. */
  maxDate?: ISODate;
  /** Первый доступный день. */
  minDate?: ISODate;
};

export function Calendar({ value, onChange, maxDate, minDate }: CalendarProps) {
  const [month, setMonth] = useState(() => monthOf(value));
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setMonth(monthOf(value));
  }

  const previous = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);
  const range = ({ year, month: number }: Month) => monthRange(year, number);

  return (
    <View>
      <View style={styles.header}>
        <IconButton
          icon="caret-left"
          accessibilityLabel="Предыдущий месяц"
          disabled={minDate !== undefined && range(previous).to < minDate}
          onPress={() => setMonth(previous)}
        />
        <View aria-live="polite" style={styles.title}>
          <AppText variant="headline" align="center">
            {formatMonthYear(month.year, month.month)}
          </AppText>
        </View>
        <IconButton
          icon="caret-right"
          accessibilityLabel="Следующий месяц"
          disabled={maxDate !== undefined && range(next).from > maxDate}
          onPress={() => setMonth(next)}
        />
      </View>
      <View style={styles.week}>
        {WEEKDAYS.map((name) => (
          <View key={name} style={[styles.cell, styles.weekday]}>
            <AppText variant="captionStrong" color="ink-3" maxScale={MAX_SCALE}>
              {name}
            </AppText>
          </View>
        ))}
      </View>
      {monthGrid(month.year, month.month).map((week, index) => (
        <View key={index} style={styles.week}>
          {week.map((date, column) =>
            date ? (
              <Day
                key={column}
                date={date}
                selected={date === value}
                disabled={
                  (minDate !== undefined && date < minDate) ||
                  (maxDate !== undefined && date > maxDate)
                }
                onPress={onChange}
              />
            ) : (
              <View key={column} style={styles.cell} />
            ),
          )}
        </View>
      ))}
    </View>
  );
}

type DayProps = {
  date: ISODate;
  selected: boolean;
  disabled: boolean;
  onPress: (date: ISODate) => void;
};

function Day({ date, selected, disabled, onPress }: DayProps) {
  const { colors } = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      aria-label={formatFullDate(date)}
      {...selectionProps(selected)}
      disabled={disabled}
      onPress={() => onPress(date)}
      style={({ pressed }) => [
        styles.cell,
        styles.day,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <View style={[styles.circle, selected && { backgroundColor: colors.primary }]}>
        <AppText
          variant="body"
          color={selected ? 'on-primary' : disabled ? 'ink-3' : 'ink'}
          maxScale={MAX_SCALE}
        >
          {Number(date.slice(-2))}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touchTarget,
    marginBottom: spacing['space-4'],
  },
  title: {
    flex: 1,
    minWidth: 0,
  },
  week: {
    flexDirection: 'row',
  },
  cell: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekday: {
    minHeight: WEEKDAY_HEIGHT,
  },
  day: {
    minHeight: ROW_HEIGHT,
  },
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    width: touchTarget,
    height: touchTarget,
    borderRadius: touchTarget / 2,
  },
  pressed: {
    opacity: opacity.pressed,
  },
  disabled: {
    opacity: opacity.disabled,
  },
});
