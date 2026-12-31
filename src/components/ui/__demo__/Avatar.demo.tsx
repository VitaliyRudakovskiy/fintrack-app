import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import type { DemoSection } from './types';

const SIZES = [20, 32, 40, 44, 64] as const;
const ANNA = '#8A3B5C';
const MAXIM = '#2B5F8A';
const COLORS = ['#F2C14E', '#BBD3E8', '#777777', '#FFFFFF', '#000000', 'red'];
const PLATE = 44;
const BADGE_OFFSET = 29;

function Plate({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.plate, { backgroundColor: colors['surface-2'] }]}>
      <Icon name="shopping-cart" size={22} color="cat-food" />
      <View style={styles.badge}>{children}</View>
    </View>
  );
}

function AvatarDemo() {
  const { colors } = useTheme();
  const [calls, setCalls] = useState(0);
  const count = () => setCalls(calls + 1);

  return (
    <View style={[styles.list, { backgroundColor: colors.surface }]}>
      <AppText variant="headline">Размеры</AppText>
      <View style={styles.row}>
        {SIZES.map((size) => (
          <Avatar key={size} name="Анна" color={ANNA} size={size} />
        ))}
      </View>
      <View style={styles.row}>
        {SIZES.map((size) => (
          <Avatar key={size} name="Максим" color={MAXIM} size={size} />
        ))}
      </View>

      <AppText variant="headline">Цвета</AppText>
      <View style={styles.row}>
        {COLORS.map((color) => (
          <Avatar key={color} name="Анна" color={color} size={40} />
        ))}
      </View>

      <AppText variant="headline">Поверх плитки</AppText>
      <View style={styles.row}>
        <Plate>
          <Avatar name="Анна" color={ANNA} size={20} ring />
        </Plate>
        <Plate>
          <Avatar name="Максим" color={MAXIM} size={20} ring />
        </Plate>
      </View>

      <AppText variant="headline">Нажимаемые</AppText>
      <View style={styles.row}>
        {SIZES.map((size) => (
          <Avatar key={size} name="Анна" color={ANNA} size={size} onPress={count} />
        ))}
      </View>
      <AppText variant="body">{`Нажато раз: ${calls}`}</AppText>

      <AppText variant="headline">Без имени</AppText>
      <View style={styles.row}>
        {SIZES.map((size) => (
          <Avatar key={size} name=" " color={ANNA} size={size} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing['space-12'],
    padding: spacing['space-12'],
    borderRadius: radius['r-control'],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-12'],
  },
  plate: {
    width: PLATE,
    height: PLATE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius['r-control'],
  },
  badge: {
    position: 'absolute',
    left: BADGE_OFFSET,
    top: BADGE_OFFSET,
  },
});

const section: DemoSection = { id: 'avatar', title: 'Avatar', Component: AvatarDemo };
export default section;
