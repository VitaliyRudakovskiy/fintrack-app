import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Calendar } from '@/components/ui/Calendar';
import { Chip } from '@/components/ui/Chip';
import { previousDay, type ISODate } from '@/lib/dates';
import { spacing } from '@/theme/layout';

type DateSheetProps = {
  value: ISODate;
  today: ISODate;
  /** null: сегодня, и завтра это будет уже другая дата. */
  onSelect: (date: ISODate | null) => void;
  visible: boolean;
  onClose: () => void;
};

const dayNumber = (date: ISODate) => Number(date.slice(-2));

/** День операции. Любой выбор закрывает панель. */
export function DateSheet({ value, today, onSelect, visible, onClose }: DateSheetProps) {
  const yesterday = previousDay(today);
  const select = (date: ISODate) => {
    onSelect(date === today ? null : date);
    onClose();
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Когда">
      <View style={styles.content}>
        <View style={styles.days}>
          <Chip
            label={`Сегодня, ${dayNumber(today)}`}
            selected={value === today}
            onPress={() => select(today)}
          />
          <Chip
            label={`Вчера, ${dayNumber(yesterday)}`}
            selected={value === yesterday}
            onPress={() => select(yesterday)}
          />
        </View>
        <Calendar value={value} maxDate={today} onChange={select} />
        <AppText variant="caption" color="ink-3">
          Будущую дату выбрать нельзя.
        </AppText>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing['space-12'],
  },
  days: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing['space-8'],
  },
});
