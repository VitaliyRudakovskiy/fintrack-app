import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { sections } from '@/components/ui/__demo__/sections';
import { AppText } from '@/components/ui/AppText';
import type { ColorScheme } from '@/theme/colors';
import { radius, spacing, touchTarget } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

const THEMES: readonly { scheme: ColorScheme; title: string }[] = [
  { scheme: 'light', title: 'Светлая' },
  { scheme: 'dark', title: 'Тёмная' },
];

export function Showcase() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ section?: string }>();
  const section = sections.find(({ id }) => id === params.section);

  const content = section ? <section.Component /> : <SectionList />;

  return (
    <View
      testID="fintrack-dev-showcase"
      style={[
        styles.screen,
        {
          backgroundColor: colors.bg,
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      <Header title={section?.title ?? 'Компоненты'} canLeave={section !== undefined} />
      {section?.layout === 'full' ? (
        <View style={[styles.full, { paddingBottom: insets.bottom }]}>{content}</View>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: insets.bottom + spacing['space-20'] },
          ]}
        >
          {content}
        </ScrollView>
      )}
    </View>
  );
}

function Header({ title, canLeave }: { title: string; canLeave: boolean }) {
  const { colors } = useTheme();
  const router = useRouter();

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/dev/components');
    }
  };

  return (
    <View style={[styles.header, { borderBottomColor: colors.line }]}>
      {canLeave ? (
        <Pressable accessibilityRole="button" onPress={goBack} style={styles.back}>
          <AppText variant="label" color="primary">
            Назад
          </AppText>
        </Pressable>
      ) : null}
      <View style={styles.title}>
        <AppText variant="headline" accessibilityRole="header">
          {title}
        </AppText>
      </View>
      <ThemeSwitch />
    </View>
  );
}

function ThemeSwitch() {
  const { colors, scheme: current, setMode } = useTheme();

  return (
    <View role="radiogroup" aria-label="Тема" style={styles.themes}>
      {THEMES.map(({ scheme, title }) => {
        const selected = scheme === current;
        return (
          <Pressable
            key={scheme}
            role="radio"
            aria-checked={selected}
            onPress={() => setMode(scheme)}
            style={[
              styles.theme,
              { backgroundColor: selected ? colors.primary : colors['surface-2'] },
            ]}
          >
            <AppText variant="label" color={selected ? 'on-primary' : 'ink'}>
              {title}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

function SectionList() {
  const { colors } = useTheme();

  return (
    <View>
      {sections.map(({ id, title }) => (
        <Link key={id} push asChild href={{ pathname: '/dev/components', params: { section: id } }}>
          <Pressable style={StyleSheet.flatten([styles.row, { borderBottomColor: colors.line }])}>
            <AppText variant="body">{title}</AppText>
          </Pressable>
        </Link>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing['space-12'],
    rowGap: spacing['space-8'],
    paddingHorizontal: spacing['space-20'],
    paddingVertical: spacing['space-8'],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  back: {
    minWidth: touchTarget,
    minHeight: touchTarget,
    justifyContent: 'center',
  },
  title: {
    flexGrow: 1,
    flexShrink: 1,
  },
  themes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing['space-8'],
  },
  theme: {
    minWidth: touchTarget,
    minHeight: touchTarget,
    justifyContent: 'center',
    paddingHorizontal: spacing['space-12'],
    borderRadius: radius['r-control'],
  },
  full: {
    flex: 1,
  },
  scrollContent: {
    padding: spacing['space-20'],
  },
  row: {
    minHeight: touchTarget,
    justifyContent: 'center',
    paddingVertical: spacing['space-12'],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
