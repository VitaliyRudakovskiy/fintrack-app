import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Deposit } from '@/api/deposits';
import { queryKeys } from '@/api/keys';
import { getSavingsDeposits } from '@/api/savings';
import { useRetry } from '@/api/useRetry';
import { AppText } from '@/components/ui/AppText';
import { Icon } from '@/components/ui/Icon';
import { LoadError } from '@/components/ui/LoadError';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatDayMonth, formatFullDate, monthOf, toMinskDate, type ISODate } from '@/lib/dates';
import { formatMoney, spokenMoney } from '@/lib/money';
import { useToday } from '@/lib/useToday';
import { opacity, radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

const LAST = { limit: 1 };
const TITLE = 'Пополнения';
const HEIGHT = 48;
const PADDING = 14;
const ICON = 20;
const CARET = 18;
const VALUE = { width: 130, height: 17 };
/** Уже этого названия нет: значение уходит на вторую строку. */
const TITLE_MIN = 64;

function depositDate({ created_at }: Deposit, today: ISODate): string {
  const date = toMinskDate(created_at);
  return monthOf(date).year === monthOf(today).year ? formatDayMonth(date) : formatFullDate(date);
}

/** Строка с последним пополнением копилки, ведёт к истории. */
export function DepositsLink() {
  const { colors } = useTheme();
  const today = useToday();
  const { data, isError, refetch } = useQuery({
    queryKey: queryKeys.savingsDeposits.list(LAST),
    queryFn: ({ signal }) => getSavingsDeposits(LAST, signal),
  });
  const { retrying, retry } = useRetry(refetch);
  const failed = isError || retrying;

  const last = data?.[0];
  const date = last && depositDate(last, today);

  return (
    <>
      {failed ? <LoadError variant="inline" retrying={retrying} onRetry={retry} /> : null}
      <Pressable
        accessibilityRole="button"
        aria-label={last ? `${TITLE}, ${date}, ${spokenMoney(last.amount_cents)}` : TITLE}
        onPress={() => router.navigate('/savings/deposits')}
        style={({ pressed }) => [
          styles.link,
          { backgroundColor: colors['savings-tint'] },
          pressed && styles.pressed,
        ]}
      >
        <Icon name="clock-counter-clockwise" size={ICON} color="on-savings" />
        <View style={styles.texts}>
          <View style={styles.title}>
            <AppText variant="body" color="on-savings" numberOfLines={1}>
              {TITLE}
            </AppText>
          </View>
          {last ? (
            <AppText variant="captionStrong" color="on-savings" tabular>
              {`${date}, ${formatMoney(last.amount_cents)}`}
            </AppText>
          ) : data || failed ? null : (
            <Skeleton {...VALUE} tone="savings" />
          )}
        </View>
        <Icon name="caret-right" size={CARET} color="on-savings" />
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-12'],
    minHeight: HEIGHT,
    paddingVertical: spacing['space-8'],
    paddingHorizontal: PADDING,
    borderRadius: radius['r-control'],
  },
  texts: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing['space-12'],
    minWidth: 0,
  },
  title: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: TITLE_MIN,
  },
  pressed: {
    opacity: opacity.pressed,
  },
});
