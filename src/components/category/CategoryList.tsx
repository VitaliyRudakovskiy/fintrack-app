import { View } from 'react-native';

import type { Category } from '@/api/categories';
import { ListRow } from '@/components/ui/ListRow';
import { categoryColor } from '@/theme/category-color';
import { useTheme } from '@/theme/ThemeProvider';

type CategoryListProps = {
  categories: Category[];
  value: number | null;
  onSelect: (id: number) => void;
};

export function CategoryList({ categories, value, onSelect }: CategoryListProps) {
  const { colors, scheme } = useTheme();

  return (
    <View>
      {categories.map(({ id, name, icon, color }) => (
        <ListRow
          key={id}
          icon={icon}
          iconColor={color ? categoryColor(color, scheme) : colors['cat-other']}
          title={name}
          trailing={id === value ? 'check' : 'none'}
          onPress={() => onSelect(id)}
        />
      ))}
    </View>
  );
}
