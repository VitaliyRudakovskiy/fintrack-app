import { StyleSheet, View } from 'react-native';

import { formatMoney, spokenMoney } from '@/lib/money';
import { categoryColor } from '@/theme/category-color';
import { radius } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { MoneyRow } from './MoneyRow';

const MIN_HEIGHT = 64;
const ICON_AREA = 48;
const PLATE_SIZE = 44;
const ICON_SIZE = 22;
const AUTHOR_OFFSET = 29;

type TransactionRowProps = {
  categoryName: string;
  icon: string | null;
  /** Светлый цвет категории из API. */
  color: string | null;
  subtitle?: string;
  /** Знак задаёт type, знак самого числа не важен. */
  amountCents: number;
  type: 'income' | 'expense';
  authorName: string;
  authorColor: string;
  onPress?: () => void;
};

export function TransactionRow({
  categoryName,
  icon,
  color,
  subtitle,
  amountCents,
  type,
  authorName,
  authorColor,
  onPress,
}: TransactionRowProps) {
  const { colors, scheme } = useTheme();
  const tint = color ? categoryColor(color, scheme) : colors['cat-other'];
  const income = type === 'income';
  const cents = Math.abs(amountCents);
  const author = authorName.trim();

  const spoken = [
    categoryName,
    subtitle,
    income ? `плюс ${spokenMoney(cents)}` : spokenMoney(-cents),
    // «Записала» или «записал» сказать нельзя: пола в API нет.
    author && `автор ${author}`,
  ];

  return (
    <MoneyRow
      leading={
        <View style={styles.iconArea}>
          <View style={[styles.plate, { backgroundColor: colors['surface-2'] }]}>
            <Icon name={icon} size={ICON_SIZE} color={tint} />
          </View>
          <View style={styles.author}>
            <Avatar name={authorName} color={authorColor} size={20} ring />
          </View>
        </View>
      }
      title={categoryName}
      subtitle={subtitle}
      amount={income ? formatMoney(cents, { sign: true }) : formatMoney(-cents)}
      amountColor={income ? 'income' : 'ink'}
      spoken={spoken.filter(Boolean).join(', ')}
      minHeight={MIN_HEIGHT}
      onPress={onPress}
    />
  );
}

const styles = StyleSheet.create({
  iconArea: {
    width: ICON_AREA,
    height: ICON_AREA,
  },
  plate: {
    width: PLATE_SIZE,
    height: PLATE_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius['r-control'],
  },
  author: {
    position: 'absolute',
    left: AUTHOR_OFFSET,
    top: AUTHOR_OFFSET,
  },
});
