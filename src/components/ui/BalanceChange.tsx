import { Pressable, StyleSheet, View } from 'react-native';

import { formatMoney, spokenMoney } from '@/lib/money';
import { spokenProps } from '@/lib/spokenProps';
import { useFontScale } from '@/lib/useFontScale';
import { opacity, spacing, touchTarget } from '@/theme/layout';
import type { TextVariant } from '@/theme/typography';

import { AppText } from './AppText';
import { Icon } from './Icon';
import { MoneyLayer, useLayerColors } from './MoneyLayer';
import { Skeleton } from './Skeleton';

const CARET_SIZE = 16;
const SKELETON = { width: 80, height: 16 };

const LAYER_HEIGHT = 60;
const LAYER_SIDES = 18;

const LOOKS = {
  inline: { label: 'label', from: 'label', to: 'labelStrong', arrow: 16 },
  layer: { label: 'labelStrong', from: 'body', to: 'amountSmall', arrow: 18 },
} as const satisfies Record<
  string,
  { label: TextVariant; from: TextVariant; to: TextVariant; arrow: number }
>;

type BalanceChangeProps = {
  label: string;
  /** null и undefined: баланс ещё загружается. */
  fromCents: number | null | undefined;
  /** Без него видна только текущая сумма. */
  toCents?: number;
  /** inline: строка на чужом фоне; layer: слой, несколько складывает LayerStack. */
  variant: 'inline' | 'layer';
  tone: 'personal' | 'savings' | 'goal';
  onPress?: () => void;
  showCaret?: boolean;
};

function spokenChange(from: number | null | undefined, to: number | undefined): string {
  if (from == null) return 'загрузка';
  if (to === undefined) return spokenMoney(from);
  return `было ${spokenMoney(from)}, станет ${spokenMoney(to)}`;
}

export function BalanceChange({
  label,
  fromCents,
  toCents,
  variant,
  tone,
  onPress,
  showCaret = false,
}: BalanceChangeProps) {
  const { text, textSecondary } = useLayerColors(tone);
  const look = LOOKS[variant];
  // Крупные суммы встают под подпись, а не сжимают её.
  const grown = useFontScale() > 1;
  const layer = variant === 'layer';
  const spoken = `${label}: ${spokenChange(fromCents, toCents)}`;
  const gap = layer ? styles.layerGap : styles.inlineGap;

  const caret = showCaret ? <Icon name="caret-down" size={CARET_SIZE} color={text} /> : null;

  const amounts =
    fromCents == null ? (
      <>
        {/* Свою подпись «Загрузка» скелет здесь не читает: она уже в общей фразе. */}
        <View aria-hidden>
          <Skeleton {...SKELETON} tone={tone} />
        </View>
        {caret}
      </>
    ) : (
      <>
        {toCents === undefined ? null : (
          <View style={[styles.part, gap]}>
            <AppText variant={look.from} color={textSecondary} numberOfLines={1}>
              {formatMoney(fromCents)}
            </AppText>
            <Icon name="arrow-right" size={look.arrow} color={textSecondary} />
          </View>
        )}
        <View style={[styles.part, gap]}>
          <AppText variant={look.to} color={text} numberOfLines={1}>
            {formatMoney(toCents ?? fromCents)}
          </AppText>
          {caret}
        </View>
      </>
    );

  const row = [styles.row, gap, layer ? styles.layer : styles.inline, grown && styles.wrap];
  const content = (
    <>
      <View style={layer ? styles.layerLabel : grown ? styles.whole : styles.inlineLabel}>
        <AppText variant={look.label} color={layer ? text : textSecondary} numberOfLines={1}>
          {label}
        </AppText>
      </View>
      <View
        style={[
          styles.amounts,
          gap,
          layer ? styles.layerAmounts : [styles.inlineAmounts, grown && styles.whole],
        ]}
      >
        {amounts}
      </View>
    </>
  );

  if (layer) {
    return (
      <MoneyLayer tone={tone} onPress={onPress} accessibilityLabel={spoken}>
        <View {...(onPress ? undefined : spokenProps(spoken))} style={row}>
          {content}
        </View>
      </MoneyLayer>
    );
  }

  if (!onPress) {
    return (
      <View {...spokenProps(spoken)} style={row}>
        {content}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      aria-label={spoken}
      onPress={onPress}
      style={({ pressed }) => [row, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inline: {
    justifyContent: 'center',
    minHeight: touchTarget,
  },
  inlineGap: {
    columnGap: 6,
  },
  inlineLabel: {
    flexShrink: 1,
    minWidth: 32,
  },
  // Предел в долях, а не сжатие: иначе суммы переносились бы раньше, чем сократится подпись.
  inlineAmounts: {
    maxWidth: '85%',
    justifyContent: 'center',
  },
  wrap: {
    flexWrap: 'wrap',
  },
  whole: {
    maxWidth: '100%',
  },
  layer: {
    flexWrap: 'wrap',
    alignContent: 'center',
    minHeight: LAYER_HEIGHT,
    paddingHorizontal: LAYER_SIDES,
    paddingVertical: spacing['space-8'],
  },
  layerGap: {
    columnGap: 10,
  },
  // Нулевая основа: суммы уходят на вторую строку, только когда не помещается «Мой баланс».
  layerLabel: {
    flexBasis: 0,
    flexGrow: 1,
    minWidth: 92,
  },
  layerAmounts: {
    maxWidth: '100%',
    marginLeft: 'auto',
    justifyContent: 'flex-end',
  },
  amounts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    flexShrink: 0,
  },
  part: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
  },
  pressed: {
    opacity: opacity.pressed,
  },
});
