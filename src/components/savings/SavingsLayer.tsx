import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { queryKeys } from '@/api/keys';
import { getSavings } from '@/api/savings';
import { useRetry } from '@/api/useRetry';
import { AmountText } from '@/components/ui/AmountText';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { LoadError } from '@/components/ui/LoadError';
import { MoneyLayer } from '@/components/ui/MoneyLayer';
import { Skeleton } from '@/components/ui/Skeleton';
import { useButtonBasis } from '@/lib/useFontScale';
import { spacing } from '@/theme/layout';

import { DepositsLink } from './DepositsLink';

const HERO = { width: 220, height: 62 };
/** При шрифте 200% сумма меньше, но целиком. */
const HERO_MIN = 24;

/** Копилка: сумма, действия и последнее пополнение. */
export function SavingsLayer() {
  const { data, isError, refetch } = useQuery({
    queryKey: queryKeys.savings,
    queryFn: ({ signal }) => getSavings(signal),
  });
  const { retrying, retry } = useRetry(refetch);
  const failed = isError || retrying;
  const action = [styles.action, { flexBasis: useButtonBasis() }];

  return (
    <MoneyLayer tone="savings">
      <View style={styles.layer}>
        {failed ? <LoadError variant="inline" retrying={retrying} onRetry={retry} /> : null}
        <View style={styles.sum}>
          <AppText variant="label" color="on-savings-2" accessibilityRole="header">
            Общая копилка, BYN
          </AppText>
          {data ? (
            <AmountText
              variant="amountHero"
              minFontSize={HERO_MIN}
              color="on-savings"
              cents={data.balance_cents}
            />
          ) : failed ? null : (
            <Skeleton {...HERO} tone="savings" />
          )}
        </View>
        <View style={styles.actions}>
          <View style={action}>
            <Button
              title="Пополнить"
              variant="savings"
              fullWidth
              onPress={() => router.navigate('/deposit')}
            />
          </View>
          <View style={action}>
            <Button
              title="Потратить"
              variant="savingsSoft"
              fullWidth
              disabled={!data || data.balance_cents <= 0}
              onPress={() => router.navigate('/operation/new?source=savings')}
            />
          </View>
        </View>
        <DepositsLink />
      </View>
    </MoneyLayer>
  );
}

const styles = StyleSheet.create({
  layer: {
    gap: spacing['space-12'],
    paddingTop: spacing['space-16'],
    paddingHorizontal: spacing['space-20'],
    paddingBottom: spacing['space-24'],
  },
  sum: {
    gap: 2,
  },
  actions: {
    flexDirection: 'row',
    // При крупном шрифте кнопки встают одна под другой: слово не рвётся.
    flexWrap: 'wrap',
    gap: 10,
  },
  action: {
    flexGrow: 1,
  },
});
