import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Calendar } from '@/components/ui/Calendar';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { selectionProps } from '@/lib/a11y';
import { monthOf, monthRange, monthShort, type ISODate, type Period } from '@/lib/dates';
import { usePeriod } from '@/lib/period';
import { useFontScale } from '@/lib/useFontScale';
import { useToday } from '@/lib/useToday';
import { opacity, radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { dateFieldLabel, isFutureMonth, selectedMonth } from './periodDraft';

const MONTH_HEIGHT = 46;
const FIELD_HEIGHT = 48;
const FIELD_ICON = 20;
const FIELD_PADDING = 14;
/** «По 30 сентября» и всё, что в поле кроме текста. */
const FIELD_TEXT = 112;
const FIELD_REST = 2 * FIELD_PADDING + FIELD_ICON + spacing['space-8'];
/** По четыре месяца в ряду. */
const ROWS = [1, 5, 9].map((first) => [0, 1, 2, 3].map((shift) => first + shift));

type PeriodSheetProps = { visible: boolean; onClose: () => void };

/** Месяц или свои даты. Период меняет только «Показать». */
export function PeriodSheet({ visible, onClose }: PeriodSheetProps) {
  const { from, to, setMonth, setRange } = usePeriod();
  const today = useToday();
  const [draft, setDraft] = useState<Period>({ from, to });
  const [year, setYear] = useState(monthOf(to).year);
  /** Конец, который выбирают в календаре. */
  const [picking, setPicking] = useState<keyof Period | null>(null);

  // Сброс при открытии, а не при закрытии: уезжающая панель не меняется на глазах.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setDraft({ from, to });
      setYear(monthOf(to).year);
      setPicking(null);
    }
  }

  const current = monthOf(today);
  const backwards = draft.from > draft.to;

  const show = () => {
    const month = selectedMonth(draft);
    if (month) setMonth(month.year, month.month);
    else setRange(draft.from, draft.to);
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Период"
      footer={
        picking ? undefined : (
          <View style={styles.footer}>
            {backwards ? (
              <View role="alert">
                <AppText variant="captionBold" color="danger" align="center">
                  Начало позже конца
                </AppText>
              </View>
            ) : null}
            <Button title="Показать" fullWidth disabled={backwards} onPress={show} />
          </View>
        )
      }
    >
      {picking ? (
        <Calendar
          value={draft[picking]}
          maxDate={monthRange(current.year, current.month).to}
          onChange={(date) => {
            setDraft({ ...draft, [picking]: date });
            setPicking(null);
          }}
        />
      ) : (
        <View>
          <View style={styles.year}>
            <IconButton
              icon="caret-left"
              accessibilityLabel="Предыдущий год"
              onPress={() => setYear(year - 1)}
            />
            <View aria-live="polite">
              <AppText variant="headline">{String(year)}</AppText>
            </View>
            <IconButton
              icon="caret-right"
              accessibilityLabel="Следующий год"
              blocked={year >= current.year}
              onPress={() => setYear(year + 1)}
            />
          </View>
          <Months
            year={year}
            draft={draft}
            today={today}
            onSelect={(month) => setDraft(monthRange(year, month))}
          />
          <View style={styles.own}>
            <AppText variant="labelStrong" color="ink-2">
              Или свои даты
            </AppText>
          </View>
          <View style={[styles.row, styles.dates]}>
            <DateField
              label={`С ${dateFieldLabel(draft.from, today)}`}
              onPress={() => setPicking('from')}
            />
            <DateField
              label={`По ${dateFieldLabel(draft.to, today)}`}
              onPress={() => setPicking('to')}
            />
          </View>
        </View>
      )}
    </BottomSheet>
  );
}

type MonthsProps = {
  year: number;
  draft: Period;
  today: ISODate;
  onSelect: (month: number) => void;
};

function Months({ year, draft, today, onSelect }: MonthsProps) {
  const { colors } = useTheme();
  const chosen = selectedMonth(draft);

  return (
    <View style={styles.months}>
      {ROWS.map((months) => (
        <View key={months[0]} style={styles.row}>
          {months.map((month) => {
            const selected = chosen?.year === year && chosen.month === month;
            const future = isFutureMonth({ year, month }, today);
            const name = monthShort(month);
            return (
              <Pressable
                key={month}
                accessibilityRole="button"
                aria-label={name}
                {...selectionProps(selected)}
                disabled={future}
                onPress={() => onSelect(month)}
                style={({ pressed }) => [
                  styles.cell,
                  styles.month,
                  { backgroundColor: colors[selected ? 'primary' : 'surface-2'] },
                  pressed && styles.pressed,
                  future && styles.future,
                ]}
              >
                <AppText
                  variant={selected ? 'labelStrong' : 'label'}
                  color={selected ? 'on-primary' : future ? 'ink-3' : 'ink'}
                  numberOfLines={1}
                >
                  {name}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function DateField({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  const scale = useFontScale();
  return (
    <Pressable
      accessibilityRole="button"
      aria-label={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.cell,
        styles.field,
        scale > 1 && { flexBasis: FIELD_TEXT * scale + FIELD_REST },
        { backgroundColor: colors['surface-2'] },
        pressed && styles.pressed,
      ]}
    >
      <Icon name="calendar-blank" size={FIELD_ICON} color="ink-2" />
      <View style={styles.fieldText}>
        <AppText variant="label">{label}</AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  footer: {
    gap: spacing['space-8'],
  },
  year: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: spacing['space-12'],
  },
  months: {
    gap: spacing['space-8'],
  },
  row: {
    flexDirection: 'row',
    gap: spacing['space-8'],
  },
  // При крупном шрифте поля дат встают одно под другим.
  dates: {
    flexWrap: 'wrap',
  },
  cell: {
    flex: 1,
    minWidth: 0,
    borderRadius: radius['r-control'],
  },
  month: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: MONTH_HEIGHT,
  },
  own: {
    paddingTop: spacing['space-16'],
    paddingBottom: spacing['space-12'],
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-8'],
    minHeight: FIELD_HEIGHT,
    paddingHorizontal: FIELD_PADDING,
    paddingVertical: spacing['space-4'],
  },
  fieldText: {
    flex: 1,
    minWidth: 0,
  },
  pressed: {
    opacity: opacity.pressed,
  },
  future: {
    opacity: opacity.disabled,
  },
});
