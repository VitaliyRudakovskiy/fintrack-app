import type { Icon as PhosphorIcon } from 'phosphor-react-native';
import { View } from 'react-native';

import type { ColorName } from '@/theme/colors';
import { useTheme } from '@/theme/ThemeProvider';

import { categoryIcons } from './icons/categories';
import { interfaceIcons } from './icons/interface';

export { categoryIconNames } from './icons/categories';

export type IconName = keyof typeof interfaceIcons | keyof typeof categoryIcons;
export type IconColor = ColorName | `#${string}`;

type IconProps = {
  /** Имя из API может быть незнакомым или пустым: тогда виден dots-three-outline. */
  name: IconName | (string & {}) | null | undefined;
  size?: number;
  color?: IconColor;
  filled?: boolean;
  /** Толще обычного; у залитого значка не действует. */
  weight?: 'bold';
};

const icons: Readonly<Record<string, PhosphorIcon>> = { ...interfaceIcons, ...categoryIcons };

const isHex = (color: IconColor): color is `#${string}` => color.startsWith('#');

export function Icon({ name, size = 24, color = 'ink', filled = false, weight }: IconProps) {
  const { colors } = useTheme();
  const Glyph =
    name && Object.hasOwn(icons, name) ? icons[name] : categoryIcons['dots-three-outline'];

  return (
    <View
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}
    >
      <Glyph
        size={size}
        color={isHex(color) ? color : colors[color]}
        weight={filled ? 'fill' : (weight ?? 'regular')}
      />
    </View>
  );
}
