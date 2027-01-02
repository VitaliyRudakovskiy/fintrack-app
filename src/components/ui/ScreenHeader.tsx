import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { goBackOrHome } from '@/lib/navigation';
import { useFontScale } from '@/lib/useFontScale';
import type { ColorName } from '@/theme/colors';
import { spacing, touchTarget } from '@/theme/layout';

import { AppText } from './AppText';
import type { IconName } from './Icon';
import { IconButton } from './IconButton';

const HEIGHT = 48;

/** Крестик у форм, стрелка у просмотра. */
const LEFT = {
  back: { icon: 'caret-left', label: 'Назад' },
  close: { icon: 'x', label: 'Закрыть' },
} as const;

type ScreenHeaderProps = {
  left?: keyof typeof LEFT | 'none';
  /** Вместо возврата назад или на «Главную». */
  onLeftPress?: () => void;
  /** Пока форма отправляется, закрыть её нельзя. */
  leftDisabled?: boolean;
  /** Цвет заголовка и значков. */
  color?: ColorName;
  /** Крупное название под кнопками, переносится целиком. */
  largeTitle?: string;
} & (
  | { title?: string; children?: never }
  /** Вместо заголовка, например переключатель «Расход / Доход». */
  | { title?: never; children: ReactNode }
) &
  (
    | {
        rightIcon: IconName;
        /** Подпись для диктора. */
        rightLabel: string;
        onRightPress: () => void;
      }
    | { rightIcon?: never; rightLabel?: never; onRightPress?: never }
  );

/** Шапка вложенного экрана. Фон задаёт слой под ней. */
export function ScreenHeader({
  left = 'back',
  onLeftPress = goBackOrHome,
  leftDisabled,
  color = 'ink',
  largeTitle,
  title,
  children,
  rightIcon,
  rightLabel,
  onRightPress,
}: ScreenHeaderProps) {
  const grown = useFontScale() > 1;
  return (
    <View>
      <View style={styles.bar}>
        {/* Места кнопок есть всегда: по ним заголовок остаётся в центре. */}
        <View style={styles.slot}>
          {left === 'none' ? null : (
            <IconButton
              icon={LEFT[left].icon}
              accessibilityLabel={LEFT[left].label}
              color={color}
              disabled={leftDisabled}
              onPress={onLeftPress}
            />
          )}
        </View>
        <View style={styles.center}>
          {title ? (
            <AppText
              variant="headline"
              color={color}
              align="center"
              numberOfLines={grown ? 2 : 1}
              accessibilityRole="header"
            >
              {title}
            </AppText>
          ) : (
            children
          )}
        </View>
        <View style={styles.slot}>
          {rightIcon ? (
            <IconButton
              icon={rightIcon}
              accessibilityLabel={rightLabel}
              color={color}
              onPress={onRightPress}
            />
          ) : null}
        </View>
      </View>
      {largeTitle ? (
        <View style={styles.large}>
          <AppText variant="titleLarge" color={color} accessibilityRole="header">
            {largeTitle}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: HEIGHT,
    paddingHorizontal: spacing['space-8'],
  },
  slot: {
    width: touchTarget,
  },
  center: {
    flex: 1,
    minWidth: 0,
  },
  large: {
    paddingTop: spacing['space-24'],
    paddingHorizontal: spacing['space-20'],
  },
});
