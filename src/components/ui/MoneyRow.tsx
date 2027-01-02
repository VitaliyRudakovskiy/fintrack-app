import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { spokenProps } from '@/lib/spokenProps';
import type { ColorName } from '@/theme/colors';
import { opacity, spacing } from '@/theme/layout';

import { AppText } from './AppText';
import { WrapRow } from './WrapRow';

type MoneyRowProps = {
  leading: ReactNode;
  title: string;
  subtitle?: string;
  amount: string;
  amountColor?: ColorName;
  /** За суммой. */
  trailing?: ReactNode;
  /** Озвучивается вместо содержимого. */
  spoken: string;
  minHeight: number;
  onPress?: () => void;
};

/** Основа строк с суммой: тексты сокращаются, сумма видна целиком. Боковые поля задаёт родитель. */
export function MoneyRow({
  leading,
  title,
  subtitle,
  amount,
  amountColor = 'ink',
  trailing,
  spoken,
  minHeight,
  onPress,
}: MoneyRowProps) {
  const content = (
    <>
      <View aria-hidden>{leading}</View>
      <WrapRow
        end={
          <AppText variant="rowAmount" color={amountColor} align="right" tabular numberOfLines={1}>
            {amount}
          </AppText>
        }
      >
        <AppText variant="body" numberOfLines={1}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" color="ink-3" numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </WrapRow>
      {trailing}
    </>
  );

  if (!onPress) {
    return (
      <View {...spokenProps(spoken)} style={[styles.row, { minHeight }]}>
        {content}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      aria-label={spoken}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { minHeight }, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-12'],
    paddingVertical: spacing['space-8'],
  },
  pressed: {
    opacity: opacity.pressed,
  },
});
