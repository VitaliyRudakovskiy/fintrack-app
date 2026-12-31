import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { NumericKeypad } from '@/components/ui/NumericKeypad';
import { TextField } from '@/components/ui/TextField';
import { spacing } from '@/theme/layout';

import type { DemoSection } from './types';

function NumericKeypadDemo() {
  const [value, setValue] = useState('42,70');
  const [note, setNote] = useState('');
  const [compact, setCompact] = useState(false);
  const [disabled, setDisabled] = useState(false);

  // Клавиатура здесь одна: две сразу слушали бы одну и ту же физическую.
  return (
    <View style={styles.list}>
      <NumericKeypad
        value={value}
        onChange={setValue}
        size={compact ? 'compact' : 'regular'}
        disabled={disabled}
      />
      <AppText variant="body">{`Значение: «${value}»`}</AppText>
      <View style={styles.buttons}>
        <Button
          title={compact ? 'Обычная' : 'Компактная'}
          size="small"
          variant="soft"
          onPress={() => setCompact(!compact)}
        />
        <Button
          title={disabled ? 'Включить' : 'Выключить'}
          size="small"
          variant="soft"
          onPress={() => setDisabled(!disabled)}
        />
      </View>
      <TextField
        label="Заметка"
        hint="Цифры отсюда не попадают в сумму"
        value={note}
        onChangeText={setNote}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing['space-16'],
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing['space-8'],
  },
});

const section: DemoSection = {
  id: 'numeric-keypad',
  title: 'NumericKeypad',
  Component: NumericKeypadDemo,
};
export default section;
