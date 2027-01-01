import { View } from 'react-native';

import type { Category } from '@/api/categories';
import { ListRow } from '@/components/ui/ListRow';
import { categoryColor } from '@/theme/category-color';
import { useTheme } from '@/theme/ThemeProvider';

type CategoryListProps = {
  categories: Category[];
  value: number | null;
  onSelect: (id: number) => void;
  /** Подпись под названием. */
  hint?: (category: Category) => string | undefined;
};

export function CategoryList({ categories, value, onSelect, hint }: CategoryListProps) {
  const { colors, scheme } = useTheme();

  return (
    <View>
      {categories.map((category) => {
        const { id, name, icon, color } = category;
        return (
          <ListRow
            key={id}
            icon={icon}
            iconColor={color ? categoryColor(color, scheme) : colors['cat-other']}
            title={name}
            subtitle={hint?.(category)}
            trailing={id === value ? 'check' : 'none'}
            onPress={() => onSelect(id)}
          />
        );
      })}
    </View>
  );
}
