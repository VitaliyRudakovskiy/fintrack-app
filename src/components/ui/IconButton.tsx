import { Pressable, StyleSheet } from 'react-native';

import { blockedProps } from '@/lib/a11y';
import { opacity, touchTarget } from '@/theme/layout';

import { Icon, type IconColor, type IconName } from './Icon';

type IconButtonProps = {
  icon: IconName;
  onPress: () => void;
  accessibilityLabel: string;
  color?: IconColor;
  /** Размер значка, а не области нажатия. */
  size?: number;
  disabled?: boolean;
  /** Вид как у disabled, но фокус остаётся: если кнопка гаснет от своего же нажатия. */
  blocked?: boolean;
};

export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  color,
  size,
  disabled = false,
  blocked = false,
}: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      aria-label={accessibilityLabel}
      {...(disabled ? { disabled } : blockedProps(blocked))}
      onPress={blocked ? undefined : onPress}
      style={({ pressed }) => [
        styles.button,
        pressed && styles.pressed,
        // После нажатой: неактивная от нажатия не меняется.
        (disabled || blocked) && styles.disabled,
      ]}
    >
      <Icon name={icon} color={color} size={size} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: touchTarget,
    minHeight: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: opacity.pressed,
  },
  disabled: {
    opacity: opacity.disabled,
  },
});
