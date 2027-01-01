import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { getGoals } from '@/api/goals';
import { queryKeys } from '@/api/keys';
import { getSavings } from '@/api/savings';
import { useMe } from '@/api/useMe';
import { useRetry } from '@/api/useRetry';
import { AmountText } from '@/components/ui/AmountText';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { LoadError } from '@/components/ui/LoadError';
import { MoneyLayer } from '@/components/ui/MoneyLayer';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatHeader } from '@/lib/dates';
import { spokenMoney } from '@/lib/money';
import { salaryLine } from '@/lib/salaryLine';
import { useToday } from '@/lib/useToday';
import { opacity, radius, spacing, touchTarget } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { goalsSummary } from './goalsSummary';

/** Видимая часть слоя, на который лёг следующий. */
const ROW_HEIGHT = 85;
const AVATAR = 32;
const RING = 2;
const LINK_WIDTH = 140;
const PERSONAL_GAP = 10;
const TEXT_GAP = 2;
/** При шрифте 200% сумма меньше, но целиком. */
const HERO_MIN = 24;
const HERO = { width: 220, height: 62 };
const AMOUNT = { width: 140, height: 31 };
const SALARY = { width: 230, height: 20 };
const GOALS_LABEL = { width: 60, height: 20 };

const openSavings = () => router.navigate('/savings');

export function PersonalLayer() {
  const today = useToday();
  const { data: me, isError, refetch } = useMe();
  const { retrying, retry } = useRetry(refetch);
  const failed = isError || retrying;
  const line =
    me && salaryLine({ salaryDates: me.salary_dates, today, balanceCents: me.balance_cents });

  return (
    <MoneyLayer tone="personal">
      <View style={styles.personal}>
        <View style={styles.top}>
          <View style={styles.date}>
            <AppText variant="label" color="on-personal-2">
              {formatHeader(today)}
            </AppText>
          </View>
          {me || failed ? (
            <ProfileButton name={me?.name ?? ''} color={me?.color ?? ''} />
          ) : (
            <Skeleton width={AVATAR} height={AVATAR} radius={AVATAR / 2} tone="personal" />
          )}
        </View>
        {failed ? <LoadError variant="inline" retrying={retrying} onRetry={retry} /> : null}
        <View style={styles.texts}>
          <AppText variant="label" color="on-personal-2" accessibilityRole="header">
            Мой баланс, BYN
          </AppText>
          {me ? (
            <AmountText
              variant="amountHero"
              minFontSize={HERO_MIN}
              color="on-personal"
              cents={me.balance_cents}
            />
          ) : failed ? null : (
            <Skeleton {...HERO} tone="personal" />
          )}
          {line ? (
            <View style={styles.salary}>
              <AppText variant="labelText" color="on-personal-2">
                {line}
              </AppText>
            </View>
          ) : me || failed ? null : (
            <View style={styles.salary}>
              <Skeleton {...SALARY} tone="personal" />
            </View>
          )}
        </View>
      </View>
    </MoneyLayer>
  );
}

/** Обводка своя: у Avatar она цвета surface и в тёмной теме слилась бы со слоем. */
function ProfileButton({ name, color }: { name: string; color: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.ring, { backgroundColor: colors['on-personal'] }]}>
      <Avatar
        name={name}
        color={color}
        size={AVATAR}
        accessibilityLabel="Профиль"
        onPress={() => router.navigate('/profile')}
      />
    </View>
  );
}

export function SavingsLayer() {
  const { data, isError, refetch } = useQuery({
    queryKey: queryKeys.savings,
    queryFn: ({ signal }) => getSavings(signal),
  });
  const { retrying, retry } = useRetry(refetch);
  const failed = isError || retrying;
  const label = 'Общая копилка';

  return (
    <MoneyLayer tone="savings">
      {failed ? <LayerError retrying={retrying} onRetry={retry} /> : null}
      <View style={styles.row}>
        <LayerLink
          accessibilityLabel={data ? `${label}, ${spokenMoney(data.balance_cents)}` : label}
          onPress={openSavings}
        >
          <View style={styles.texts}>
            <AppText variant="label" color="on-savings-2">
              {label}
            </AppText>
            {data ? (
              <AmountText variant="amountRow" color="on-savings" cents={data.balance_cents} />
            ) : failed ? null : (
              <Skeleton {...AMOUNT} tone="savings" />
            )}
          </View>
        </LayerLink>
        {/* Рядом, а не внутри: кнопка в кнопке открыла бы оба экрана. */}
        <View style={styles.action}>
          <Button
            title="Пополнить"
            variant="savings"
            size="small"
            onPress={() => router.navigate('/deposit')}
          />
        </View>
      </View>
    </MoneyLayer>
  );
}

export function GoalsLayer() {
  const { data, isError, refetch } = useQuery({
    queryKey: queryKeys.goals.list,
    queryFn: ({ signal }) => getGoals(signal),
  });
  const { retrying, retry } = useRetry(refetch);
  const failed = isError || retrying;
  const summary = data && goalsSummary(data);

  return (
    <MoneyLayer tone="goal">
      {failed ? <LayerError retrying={retrying} onRetry={retry} /> : null}
      {summary ? (
        <View style={styles.row}>
          <LayerLink
            accessibilityLabel={
              summary.cents === null
                ? summary.label
                : `${summary.label}, ${spokenMoney(summary.cents)}`
            }
            onPress={openSavings}
          >
            <View style={styles.texts}>
              <AppText variant="label" color="on-goal-2">
                {summary.label}
              </AppText>
              {summary.cents === null ? null : (
                <AmountText variant="amountRow" color="on-goal" cents={summary.cents} />
              )}
            </View>
            <View style={styles.caret}>
              <Icon name="caret-right" color="on-goal" />
            </View>
          </LayerLink>
        </View>
      ) : failed ? (
        <View style={styles.afterError} />
      ) : (
        <View style={styles.row}>
          <View style={styles.texts}>
            <Skeleton {...GOALS_LABEL} tone="goal" />
            <Skeleton {...AMOUNT} tone="goal" />
          </View>
        </View>
      )}
    </MoneyLayer>
  );
}

function LayerError(props: { retrying: boolean; onRetry: () => void }) {
  return (
    <View style={styles.error}>
      <LoadError variant="inline" {...props} />
    </View>
  );
}

type LayerLinkProps = { accessibilityLabel: string; onPress: () => void; children: ReactNode };

/** Не MoneyLayer.onPress: рядом бывают «Пополнить» и «Повторить». */
function LayerLink({ accessibilityLabel, onPress, children }: LayerLinkProps) {
  return (
    <Pressable
      accessibilityRole="button"
      aria-label={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  personal: {
    gap: PERSONAL_GAP,
    paddingHorizontal: spacing['space-20'],
    paddingBottom: spacing['space-20'],
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-12'],
    minHeight: touchTarget,
  },
  date: {
    flex: 1,
    minWidth: 0,
  },
  ring: {
    alignItems: 'center',
    justifyContent: 'center',
    width: AVATAR + 2 * RING,
    height: AVATAR + 2 * RING,
    borderRadius: AVATAR / 2 + RING,
  },
  texts: {
    flex: 1,
    minWidth: 0,
    gap: TEXT_GAP,
  },
  salary: {
    marginTop: spacing['space-4'] - TEXT_GAP,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing['space-12'],
    minHeight: ROW_HEIGHT,
    paddingHorizontal: spacing['space-20'],
  },
  // При крупном шрифте кнопка уходит под сумму, а не сжимает её до многоточия.
  link: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: LINK_WIDTH,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
    paddingVertical: spacing['space-16'],
    borderRadius: radius['r-control'],
  },
  pressed: {
    opacity: opacity.pressed,
  },
  caret: {
    alignItems: 'center',
    width: touchTarget,
  },
  // Кнопка прижата к началу своего родителя: по центру ряда стоит он.
  action: {
    paddingVertical: spacing['space-12'],
  },
  error: {
    paddingTop: spacing['space-20'],
    paddingHorizontal: spacing['space-20'],
  },
  afterError: {
    height: spacing['space-20'],
  },
});
