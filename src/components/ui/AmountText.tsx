import { useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { formatMoney, parseMoney, spokenMoney } from '@/lib/money';
import { spokenProps } from '@/lib/spokenProps';
import type { ColorName } from '@/theme/colors';
import { textStyle } from '@/theme/typography';

import { AppText } from './AppText';
import { layoutWidth, widthBeforePaint } from './layoutWidth';

const NBSP = '\u00A0';
/** Заведомо шире любой суммы: в нём измеритель не переносится. */
const MEASURER_WIDTH = 10000;

const MIN_FONT_SIZE = {
  amountInput: 40,
  amountHero: 40,
  titleLarge: 20,
  amountRow: 16,
  amountSmall: 14,
  body: 13,
} as const;

type AmountTextProps = (
  | { cents: number; text?: never }
  /** Незаконченный ввод из applyKey. */
  | { text: string; cents?: never }
) & {
  variant: keyof typeof MIN_FONT_SIZE;
  /** Нижняя граница: если сумма не помещается и так, она заканчивается многоточием. */
  minFontSize?: number;
  /** «+» у положительных cents. */
  sign?: boolean;
  color?: ColorName;
  align?: 'left' | 'center' | 'right';
};

type Fit = { base: number; minimum: number; available: number; measured: number };

/** Размер шрифта, при котором текст шириной measured при размере base входит в available. */
export function fitFontSize({ base, minimum, available, measured }: Fit): number {
  if (measured <= available) return base;
  const fitting = Math.floor((base * available) / measured);
  return Math.min(base, Math.max(minimum, fitting));
}

function formatInput(text: string): string {
  const [rubles, ...kopecks] = (text || '0').split(',');
  return [rubles.replace(/\B(?=(\d{3})+$)/g, NBSP), ...kopecks].join(',');
}

function spokenAmount(cents: number, sign: boolean): string {
  return `${sign && cents > 0 ? 'плюс ' : ''}${spokenMoney(cents)}`;
}

function spokenInput(text: string): string {
  const cents = parseMoney(text);
  return cents === null ? text : spokenMoney(cents);
}

/** Сумма в одну строку. Занимает ширину родителя. */
export function AmountText({
  cents,
  text,
  variant,
  minFontSize = MIN_FONT_SIZE[variant],
  sign = false,
  color,
  align,
}: AmountTextProps) {
  const { fontScale } = useWindowDimensions();
  const [available, setAvailable] = useState<number>();
  const [measured, setMeasured] = useState<number>();

  // Системное увеличение входит в размер, а у текста выключено (maxScale 1):
  // иначе после уменьшения система снова растянула бы сумму шире строки.
  // Мелкий шрифт maxScale не отменяет: его система применит сама.
  const base = (textStyle(variant, true).fontSize ?? minFontSize) * Math.max(1, fontScale);
  const fontSize =
    available && measured
      ? fitFontSize({ base, minimum: minFontSize, available, measured })
      : base;

  const content =
    cents === undefined ? formatInput(text) : formatMoney(cents, { sign });
  const label = cents === undefined ? spokenInput(text) : spokenAmount(cents, sign);
  const frame = useRef<ComponentRef<typeof View>>(null);
  const measurer = useRef<ComponentRef<typeof View>>(null);

  // onLayout приходит после отрисовки: при наборе на кадр мелькало бы многоточие.
  useLayoutEffect(() => {
    setAvailable((width) => widthBeforePaint(frame.current) ?? width);
    setMeasured((width) => widthBeforePaint(measurer.current) ?? width);
  }, [content, base]);

  const common = { variant, tabular: true, maxScale: 1, numberOfLines: 1 } as const;

  return (
    <View
      ref={frame}
      {...spokenProps(label)}
      onLayout={(event) => setAvailable(layoutWidth(event))}
      style={styles.amount}
    >
      <View aria-hidden style={styles.clip}>
        <View style={styles.measurer}>
          <View ref={measurer}>
            <AppText
              {...common}
              fontSize={base}
              onLayout={(event) => setMeasured(layoutWidth(event))}
            >
              {content}
            </AppText>
          </View>
        </View>
      </View>
      <View aria-hidden>
        <AppText {...common} fontSize={fontSize} color={color} align={align}>
          {content}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  amount: {
    alignSelf: 'stretch',
  },
  clip: {
    position: 'absolute',
    width: 0,
    height: 0,
    overflow: 'hidden',
    opacity: 0,
  },
  measurer: {
    position: 'absolute',
    width: MEASURER_WIDTH,
    alignItems: 'flex-start',
  },
});
