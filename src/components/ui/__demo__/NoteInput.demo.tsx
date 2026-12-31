import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { NoteInput } from '@/components/ui/NoteInput';
import { radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import type { DemoSection } from './types';

const LONG = 'Подарок маме на день рождения и цветы, '.repeat(6).slice(0, 200);

function Note({ initial, disabled }: { initial: string; disabled?: boolean }) {
  const [value, setValue] = useState(initial);
  return (
    <View style={styles.row}>
      <NoteInput value={value} onChangeText={setValue} disabled={disabled} />
    </View>
  );
}

function NoteInputDemo() {
  const { colors } = useTheme();
  const [value, setValue] = useState('');
  const [focused, setFocused] = useState(false);

  return (
    <View style={[styles.list, { backgroundColor: colors.surface }]}>
      <AppText variant="caption">{focused ? 'В фокусе' : 'Без фокуса'}</AppText>
      <View style={styles.row}>
        <NoteInput
          value={value}
          onChangeText={setValue}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
      </View>
      <Note initial="Евроопт" />
      <Note initial={LONG} />
      <Note initial="Евроопт" disabled />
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
  },
});

const section: DemoSection = { id: 'note-input', title: 'NoteInput', Component: NoteInputDemo };
export default section;
