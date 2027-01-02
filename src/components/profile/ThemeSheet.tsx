import { View } from 'react-native';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { ListRow } from '@/components/ui/ListRow';
import { useTheme, type ThemeMode } from '@/theme/ThemeProvider';

export const THEME_LABELS: Record<ThemeMode, string> = {
  system: 'Как в системе',
  light: 'Светлая',
  dark: 'Тёмная',
};
const MODES = ['system', 'light', 'dark'] as const;

type ThemeSheetProps = { visible: boolean; onClose: () => void };

/** Выбор темы. Применяется сразу и закрывает панель. */
export function ThemeSheet({ visible, onClose }: ThemeSheetProps) {
  const { mode, setMode } = useTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Тема">
      <View>
        {MODES.map((option) => (
          <ListRow
            key={option}
            title={THEME_LABELS[option]}
            trailing={option === mode ? 'check' : 'none'}
            onPress={() => {
              setMode(option);
              onClose();
            }}
          />
        ))}
      </View>
    </BottomSheet>
  );
}
