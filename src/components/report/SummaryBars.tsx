import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { layoutWidth } from '@/components/ui/layoutWidth';
import { formatMoney, spokenMoney } from '@/lib/money';
import { spokenProps } from '@/lib/spokenProps';
import type { ColorName } from '@/theme/colors';
import { radius } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { barWidths } from './barWidths';

export const BAR_HEIGHT = 40;
export const BAR_GAP = 6;
const LABEL_SIDES = 14;
const AMOUNT_GAP = 10;
// onLayout на Android округляет размеры: без запаса сумма не влезает и уходит под полосу.
const ROUNDING = 1;

type Sizes = Partial<
  Record<'row' | 'incomeLabel' | 'incomeAmount' | 'expenseLabel' | 'expenseAmount', number>
>;

type SummaryBarsProps = { incomeCents: number; expenseCents: number };

export function SummaryBars({ incomeCents, expenseCents }: SummaryBarsProps) {
  const [sizes, setSizes] = useState<Sizes>({});
  const measure = (name: keyof Sizes) => (event: LayoutChangeEvent) => {
    const width = layoutWidth(event);
    setSizes((previous) => (previous[name] === width ? previous : { ...previous, [name]: width }));
  };

  const { row, incomeLabel, incomeAmount, expenseLabel, expenseAmount } = sizes;
  const [income, expense] =
    row && incomeLabel && incomeAmount && expenseLabel && expenseAmount
      ? barWidths(
          incomeCents,
          expenseCents,
          row - Math.max(incomeAmount, expenseAmount) - AMOUNT_GAP - ROUNDING,
          incomeLabel + 2 * LABEL_SIDES,
          expenseLabel + 2 * LABEL_SIDES,
        )
      : [];

  return (
    <View style={styles.bars} onLayout={measure('row')}>
      <Bar
        label="Доходы"
        cents={incomeCents}
        background="primary"
        color="on-primary"
        width={income}
        onLabelLayout={measure('incomeLabel')}
        onAmountLayout={measure('incomeAmount')}
      />
      <Bar
        label="Расходы"
        cents={expenseCents}
        background="surface-2"
        color="ink"
        width={expense}
        onLabelLayout={measure('expenseLabel')}
        onAmountLayout={measure('expenseAmount')}
      />
    </View>
  );
}

type BarProps = {
  label: string;
  cents: number;
  background: ColorName;
  color: ColorName;
  /** undefined: размеры ещё неизвестны, строка не видна. */
  width?: number;
  onLabelLayout: (event: LayoutChangeEvent) => void;
  onAmountLayout: (event: LayoutChangeEvent) => void;
};

function Bar({ label, cents, background, color, width, onLabelLayout, onAmountLayout }: BarProps) {
  const { colors } = useTheme();
  return (
    <View
      {...spokenProps(`${label}, ${spokenMoney(cents)}`)}
      style={[styles.row, width === undefined && styles.hidden]}
    >
      <View style={[styles.bar, { width, backgroundColor: colors[background] }]}>
        <View style={styles.fixed} onLayout={onLabelLayout}>
          <AppText variant="labelStrong" color={color} numberOfLines={1}>
            {label}
          </AppText>
        </View>
      </View>
      <View style={styles.fixed} onLayout={onAmountLayout}>
        <AppText variant="headline" tabular numberOfLines={1}>
          {formatMoney(cents)}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bars: {
    gap: BAR_GAP,
  },
  row: {
    flexDirection: 'row',
    // При крупном шрифте сумма уходит под полосу, а не за край экрана.
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: AMOUNT_GAP,
  },
  hidden: {
    opacity: 0,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: BAR_HEIGHT,
    paddingHorizontal: LABEL_SIDES,
    borderRadius: radius['r-control'],
  },
  // Собственная ширина текста: по ней считается длина полосы.
  fixed: {
    flexShrink: 0,
  },
});
