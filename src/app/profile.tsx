import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Profile } from '@/api/auth';
import { getCategories } from '@/api/categories';
import { queryKeys } from '@/api/keys';
import { getProfiles, type ProfileSummary } from '@/api/profiles';
import { useRefreshByUser, useRefreshOnFocus } from '@/api/refresh';
import { useMe } from '@/api/useMe';
import { useRetry } from '@/api/useRetry';
import { SignOut } from '@/components/profile/SignOut';
import { THEME_LABELS, ThemeSheet } from '@/components/profile/ThemeSheet';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { ListRow } from '@/components/ui/ListRow';
import { LoadError } from '@/components/ui/LoadError';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Skeleton, SkeletonRows } from '@/components/ui/Skeleton';
import { salaryDatesLabel } from '@/lib/salaryDates';
import { radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

const KEYS = [queryKeys.me, queryKeys.profiles, queryKeys.categories];
const AVATAR = 64;
const NAME = { width: 120, height: 29 };
const LOGIN = { width: 100, height: 20 };
const ROW_HEIGHT = 60;
const CARD_PADDING = 14;

export default function ProfileScreen() {
  const { mode } = useTheme();
  const [choosingTheme, setChoosingTheme] = useState(false);
  const me = useMe();
  const profiles = useQuery({
    queryKey: queryKeys.profiles,
    queryFn: ({ signal }) => getProfiles(signal),
  });
  const categories = useQuery({
    queryKey: queryKeys.categories,
    queryFn: ({ signal }) => getCategories(signal),
  });
  useRefreshOnFocus(KEYS);
  const { refreshing, onRefresh } = useRefreshByUser(KEYS);
  const { retrying, retry } = useRetry(() =>
    Promise.all(
      [me, profiles, categories].map(({ isError, refetch }) => (isError ? refetch() : null)),
    ),
  );
  // Пока своего профиля нет, об остальных данных не сообщаем: на экране их тоже нет.
  const failed = retrying || me.isError || (!!me.data && (profiles.isError || categories.isError));
  const closeTheme = useCallback(() => setChoosingTheme(false), []);
  const partner = me.data && profiles.data?.find(({ id }) => id !== me.data.id);

  return (
    <Screen scroll refreshing={refreshing} onRefresh={onRefresh}>
      <ScreenHeader title="Профиль" />
      <View style={styles.content}>
        {me.data ? (
          <Person profile={me.data} />
        ) : failed ? (
          <LoadError variant="screen" retrying={retrying} onRetry={retry} />
        ) : (
          <PersonSkeleton />
        )}
        <View style={styles.rows}>
          {me.data ? (
            <>
              {failed ? <LoadError variant="inline" retrying={retrying} onRetry={retry} /> : null}
              <ListRow
                icon="tag"
                title="Категории"
                value={categories.data && String(categories.data.length)}
                trailing="chevron"
                onPress={() => router.navigate('/categories')}
              />
              <ListRow
                icon="wallet"
                title="Внести начальный остаток"
                trailing="chevron"
                onPress={() => router.navigate('/opening-balance')}
              />
            </>
          ) : failed ? null : (
            <SkeletonRows count={2} rowHeight={ROW_HEIGHT} />
          )}
          {/* Тема от профиля не зависит: строка есть и без него. */}
          <ListRow
            icon="moon"
            title="Тема"
            value={THEME_LABELS[mode]}
            trailing="chevron"
            onPress={() => setChoosingTheme(true)}
          />
          {me.data ? (
            <ListRow
              icon="calendar-blank"
              title="Дни зарплаты"
              subtitle="Задаёт администратор"
              value={salaryDatesLabel(me.data.salary_dates)}
            />
          ) : failed ? null : (
            <SkeletonRows count={1} rowHeight={ROW_HEIGHT} />
          )}
        </View>
        {partner ? <Partner profile={partner} /> : null}
        <View style={styles.signOut}>
          <SignOut />
        </View>
      </View>
      <ThemeSheet visible={choosingTheme} onClose={closeTheme} />
    </Screen>
  );
}

function Person({ profile: { name, login, color } }: { profile: Profile }) {
  return (
    <View style={styles.person}>
      {/* Имя рядом: диктор прочитал бы его дважды. */}
      <View aria-hidden>
        <Avatar name={name} color={color} size={AVATAR} />
      </View>
      <View style={styles.texts}>
        <AppText variant="title">{name}</AppText>
        <AppText variant="labelText" color="ink-3">
          {`Логин: ${login}`}
        </AppText>
      </View>
    </View>
  );
}

function Partner({ profile: { name, color } }: { profile: ProfileSummary }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.partner, { backgroundColor: colors['surface-2'] }]}>
      <View aria-hidden>
        <Avatar name={name} color={color} size={44} />
      </View>
      <View style={styles.texts}>
        <AppText variant="headline">{name}</AppText>
        <AppText variant="caption" color="ink-3">
          Копилка и цели у вас общие
        </AppText>
      </View>
    </View>
  );
}

function PersonSkeleton() {
  return (
    <View style={styles.person}>
      <Skeleton width={AVATAR} height={AVATAR} radius={AVATAR / 2} />
      <View style={[styles.texts, styles.skeletonTexts]}>
        <Skeleton {...NAME} />
        <Skeleton {...LOGIN} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingTop: spacing['space-16'],
    paddingBottom: spacing['space-20'],
    paddingHorizontal: spacing['space-20'],
  },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-16'],
  },
  texts: {
    flex: 1,
    minWidth: 0,
  },
  skeletonTexts: {
    gap: spacing['space-4'],
  },
  rows: {
    gap: spacing['space-4'],
    marginTop: spacing['space-24'],
  },
  signOut: {
    marginTop: spacing['space-8'],
  },
  partner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-12'],
    marginTop: spacing['space-8'],
    padding: CARD_PADDING,
    borderRadius: radius['r-tile'],
  },
});
