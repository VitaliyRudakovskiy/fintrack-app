import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { ListRow } from '@/components/ui/ListRow';
import { radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import type { DemoSection } from './types';

const CATEGORIES = [
  { title: 'Продукты', icon: 'shopping-cart', color: 'cat-food' },
  { title: 'Кафе', icon: 'coffee', color: 'cat-cafe' },
  { title: 'Транспорт', icon: 'taxi', color: 'cat-move' },
  { title: 'Другое', icon: null, color: 'cat-other' },
] as const;

function ListRowDemo() {
  const { colors } = useTheme();
  const [calls, setCalls] = useState(0);
  const [selected, setSelected] = useState('Продукты');
  const count = () => setCalls(calls + 1);

  return (
    <View style={[styles.list, { backgroundColor: colors.surface }]}>
      <AppText variant="headline">Профиль</AppText>
      <ListRow icon="tag" title="Категории" value="11" trailing="chevron" onPress={count} />
      <ListRow icon="moon" title="Тема" value="Как в системе" trailing="chevron" onPress={count} />
      <ListRow
        icon="calendar-blank"
        title="Дни зарплаты"
        subtitle="Задаёт администратор"
        value="5 и 20"
        trailing="chevron"
      />
      <ListRow icon="sign-out" title="Выйти" tone="danger" onPress={count} />
      <AppText variant="body">{`Нажато раз: ${calls}`}</AppText>

      <AppText variant="headline">Категория</AppText>
      {CATEGORIES.map(({ title, icon, color }) => (
        <ListRow
          key={title}
          icon={icon}
          iconColor={color}
          title={title}
          trailing={title === selected ? 'check' : 'none'}
          onPress={() => setSelected(title)}
        />
      ))}

      <AppText variant="headline">Длинные тексты</AppText>
      <ListRow
        icon="moon"
        title="Очень длинное название настройки, которое не помещается даже в две строки экрана"
        value="Как в системе"
        trailing="chevron"
        onPress={count}
      />
      <ListRow
        title="Без значка"
        subtitle="Подпись"
        value="Очень длинное значение настройки"
        trailing="check"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    paddingHorizontal: spacing['space-12'],
    paddingVertical: spacing['space-12'],
    borderRadius: radius['r-control'],
  },
});

const section: DemoSection = { id: 'list-row', title: 'ListRow', Component: ListRowDemo };
export default section;
