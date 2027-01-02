import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { spokenMoney } from '@/lib/money';
import { useFontScale } from '@/lib/useFontScale';
import { spacing } from '@/theme/layout';

const AMOUNTS = [
  { title: '50', cents: 5000 },
  { title: '100', cents: 10000 },
  { title: '200', cents: 20000 },
];
/** Второе число: сколько нужно тексту при увеличении шрифта в один раз. */
const AMOUNT_MIN = [56, 40] as const;
const OTHER_MIN = [110, 66] as const;

/** Открывает пополнение цели с готовой суммой. Сам ничего не отправляет. */
export function QuickDeposit({ goalId }: { goalId: number }) {
  const scale = useFontScale();
  const minWidth = ([usual, text]: readonly [number, number]) => Math.max(usual, text * scale);
  // Два быстрых нажатия открыли бы две формы.
  const opened = useRef(false);
  useFocusEffect(
    useCallback(() => {
      opened.current = false;
    }, []),
  );
  const open = (amount = '') => {
    if (opened.current) return;
    opened.current = true;
    router.push(`/deposit?goalId=${goalId}${amount}`);
  };

  return (
    <View style={styles.block}>
      <AppText variant="label" color="on-goal-2">
        Пополнить с моего баланса
      </AppText>
      <View style={styles.row}>
        {AMOUNTS.map(({ title, cents }) => (
          <View key={title} style={[styles.amount, { minWidth: minWidth(AMOUNT_MIN) }]}>
            <Button
              title={title}
              accessibilityLabel={`Пополнить на ${spokenMoney(cents)}`}
              variant="goalSoft"
              compact
              fullWidth
              onPress={() => open(`&amount=${cents}`)}
            />
          </View>
        ))}
        <View style={{ minWidth: minWidth(OTHER_MIN) }}>
          <Button
            title="Другая"
            accessibilityLabel="Другая сумма"
            variant="goal"
            compact
            fullWidth
            onPress={() => open()}
          />
        </View>
      </View>
      <AppText variant="caption" color="on-goal-2">
        Перед пополнением сумму можно изменить.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: spacing['space-8'],
  },
  row: {
    flexDirection: 'row',
    // При крупном шрифте «Другая» уходит на вторую строку, а не рвётся.
    flexWrap: 'wrap',
    gap: spacing['space-8'],
  },
  amount: {
    flexGrow: 1,
    flexBasis: 0,
  },
});
