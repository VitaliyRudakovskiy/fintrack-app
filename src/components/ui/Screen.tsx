import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ColorName } from '@/theme/colors';
import { spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { KeyboardArea } from './KeyboardArea';
import { RefreshScrollView } from './RefreshScrollView';
import { TopBarStyle } from './TopBarStyle';

const MAX_WIDTH = 480;

type ScreenProps = {
  /** Цвет под статус-баром: такой же, как у первого слоя. По умолчанию background. */
  topColor?: ColorName;
  background?: ColorName;
  scroll?: boolean;
  /** Стоит внизу вне прокрутки, при открытой клавиатуре над ней. */
  footer?: ReactNode;
  /** Стоит над footer, поля задаёт само: пустая область места не занимает. */
  status?: ReactNode;
  refreshing?: boolean;
  /** Жест обновления, только вместе со scroll. Спискам нужен RefreshScrollView. */
  onRefresh?: () => void;
  /** false: вырез снизу уже занят, например нижним меню. */
  bottomInset?: boolean;
  children: ReactNode;
};

/** Каркас экрана. Боковых полей у содержимого нет: цветные слои идут во всю ширину. */
export function Screen({
  background = 'surface',
  topColor = background,
  scroll = false,
  footer,
  status,
  refreshing,
  onRefresh,
  bottomInset = true,
  children,
}: ScreenProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <KeyboardArea style={[styles.root, { backgroundColor: colors.bg }]}>
      {(keyboardOpen) => {
        const bottom = keyboardOpen || !bottomInset ? 0 : insets.bottom;
        const content = { paddingBottom: footer ? 0 : bottom };
        return (
          <View
            testID="screen-column"
            style={[styles.column, { backgroundColor: colors[background] }]}
          >
            <TopBarStyle color={colors[topColor]} />
            <View
              testID="screen-top"
              style={{ height: insets.top, backgroundColor: colors[topColor] }}
            />
            <View
              style={[styles.body, { paddingLeft: insets.left, paddingRight: insets.right }]}
            >
              {scroll ? (
                <RefreshScrollView
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={[styles.scrollContent, content]}
                >
                  {children}
                </RefreshScrollView>
              ) : (
                <View style={[styles.body, content]}>{children}</View>
              )}
              {status}
              {footer ? (
                <View
                  testID="screen-footer"
                  style={[styles.footer, { paddingBottom: bottom + spacing['space-8'] }]}
                >
                  {footer}
                </View>
              ) : null}
            </View>
          </View>
        );
      }}
    </KeyboardArea>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  column: {
    flex: 1,
    alignSelf: 'center',
    width: '100%',
    maxWidth: MAX_WIDTH,
  },
  body: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  footer: {
    paddingTop: spacing['space-8'],
    paddingHorizontal: spacing['space-20'],
  },
});
