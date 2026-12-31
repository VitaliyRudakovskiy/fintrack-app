type KeyDown = Pick<KeyboardEvent, 'key' | 'repeat' | 'preventDefault'>;

/** Pressable в react-native-web нажимается пробелом только с ролью button. */
export function spaceKeyProps(onPress: () => void) {
  return {
    onKeyDown(event: KeyDown) {
      if (event.key !== ' ') return;
      event.preventDefault();
      if (!event.repeat) onPress();
    },
  };
}
