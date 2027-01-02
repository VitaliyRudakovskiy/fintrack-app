import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { queryKeys } from '@/api/keys';
import { getSavings } from '@/api/savings';
import { useMe } from '@/api/useMe';
import { useRetry } from '@/api/useRetry';
import { AmountText } from '@/components/ui/AmountText';
import { AppText } from '@/components/ui/AppText';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Icon } from '@/components/ui/Icon';
import { LoadError } from '@/components/ui/LoadError';
import { Skeleton } from '@/components/ui/Skeleton';
import { WrapRow } from '@/components/ui/WrapRow';
import { formatMoney, spokenMoney } from '@/lib/money';
import { spaceKeyProps } from '@/lib/spaceKey';
import { useFontScale } from '@/lib/useFontScale';
import { opacity, radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import type { Source } from './operationDraft';

const TITLE = 'Откуда списать';
const ROW_HEIGHT = 80;
const GAP = 10;
const MARK_SIZE = 22;
const AMOUNT = { width: 90, height: 20 };
const CAPTION = { width: 120, height: 14 };

type SourceSheetProps = {
  value: Source;
  amountCents: number;
  onSelect: (source: Source) => void;
  visible: boolean;
  onClose: () => void;
};

/** С чего списать расход. Любая строка закрывает панель. */
export function SourceSheet({ value, amountCents, onSelect, visible, onClose }: SourceSheetProps) {
  const me = useMe();
  const savings = useQuery({
    queryKey: queryKeys.savings,
    queryFn: ({ signal }) => getSavings(signal),
    enabled: visible,
  });
  const { retrying, retry } = useRetry(() =>
    Promise.all([me, savings].map(({ data, refetch }) => (data ? null : refetch()))),
  );
  const failed =
    retrying || [me, savings].some(({ data, isError }) => isError && data === undefined);

  // Копилку тратят двое: прежняя сумма могла устареть.
  const { refetch } = savings;
  useEffect(() => {
    if (visible) void refetch({ cancelRefetch: false });
  }, [visible, refetch]);

  const row = (source: Source, name: string, balance: number | undefined) => (
    <SourceRow
      source={source}
      name={name}
      balanceCents={balance}
      failed={failed}
      amountCents={amountCents}
      selected={value === source}
      onPress={() => {
        onSelect(source);
        onClose();
      }}
    />
  );

  return (
    <BottomSheet visible={visible} onClose={onClose} title={TITLE}>
      <View style={styles.content}>
        <View role="radiogroup" aria-label={TITLE} style={styles.rows}>
          {row('personal', 'Мой баланс', me.data?.balance_cents)}
          {row('savings', 'Общая копилка', savings.data?.balance_cents)}
        </View>
        {failed ? <LoadError variant="inline" retrying={retrying} onRetry={retry} /> : null}
        <AppText variant="caption" color="ink-3">
          Трата из копилки не меняет ваш баланс.
        </AppText>
      </View>
    </BottomSheet>
  );
}

type SourceRowProps = {
  source: Source;
  name: string;
  balanceCents: number | undefined;
  /** Загрузка кончилась ошибкой: суммы не будет. */
  failed: boolean;
  amountCents: number;
  selected: boolean;
  onPress: () => void;
};

function SourceRow({
  source,
  name,
  balanceCents,
  failed,
  amountCents,
  selected,
  onPress,
}: SourceRowProps) {
  const { colors } = useTheme();
  const grown = useFontScale() > 1;
  const loaded = balanceCents !== undefined;
  const left = loaded ? balanceCents - amountCents : 0;
  // Личный баланс может уйти в минус, копилка нет.
  const [word, cents] =
    source === 'savings' && left < 0 ? ['Не хватает', -left] : ['Останется', left];
  const spoken = loaded
    ? [name, spokenMoney(balanceCents), `${word.toLowerCase()} ${spokenMoney(cents)}`].join(', ')
    : name;

  return (
    <Pressable
      role="radio"
      aria-checked={selected}
      aria-label={spoken}
      onPress={onPress}
      {...spaceKeyProps(onPress)}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: colors[source] },
        pressed && styles.pressed,
      ]}
    >
      <WrapRow
        endWhole={loaded}
        end={
          loaded && grown ? (
            <AmountText variant="amountSmall" color={`on-${source}`} cents={balanceCents} />
          ) : loaded ? (
            <AppText variant="amountSmall" color={`on-${source}`} tabular numberOfLines={1}>
              {formatMoney(balanceCents)}
            </AppText>
          ) : failed ? null : (
            <Skeleton {...AMOUNT} tone={source} />
          )
        }
      >
        <AppText variant="headline" color={`on-${source}`} numberOfLines={1}>
          {name}
        </AppText>
        {loaded ? (
          <AppText variant="caption" color={`on-${source}-2`}>
            {`${word} ${formatMoney(cents)}`}
          </AppText>
        ) : failed ? null : (
          <Skeleton {...CAPTION} tone={source} />
        )}
      </WrapRow>
      <Icon
        name={selected ? 'check-circle' : 'circle'}
        size={MARK_SIZE}
        color={`on-${source}`}
        filled={selected}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: GAP,
  },
  rows: {
    gap: GAP,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-12'],
    minHeight: ROW_HEIGHT,
    paddingVertical: spacing['space-8'],
    paddingHorizontal: spacing['space-16'],
    borderRadius: radius['r-tile'],
  },
  pressed: {
    opacity: opacity.pressed,
  },
});
