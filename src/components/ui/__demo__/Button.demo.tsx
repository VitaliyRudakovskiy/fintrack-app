import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import type { DemoSection } from './types';

function ButtonDemo() {
  const { colors } = useTheme();
  const [loading, setLoading] = useState(false);
  const [presses, setPresses] = useState(0);
  const common = { loading, onPress: () => setPresses((count) => count + 1) };

  return (
    <View style={styles.list}>
      <Button
        title={loading ? 'Выключить загрузку' : 'Включить загрузку'}
        variant="soft"
        size="small"
        onPress={() => setLoading(!loading)}
      />
      <AppText variant="caption">{`Нажатий: ${presses}`}</AppText>

      <AppText variant="headline">Варианты</AppText>
      <Button {...common} fullWidth title="Записать расход" />
      <Button {...common} fullWidth title="Потратить" variant="soft" />
      <Button {...common} fullWidth title="Удалить операцию" variant="danger" />
      <Button {...common} fullWidth title="Введите сумму" disabled />
      <View style={[styles.panel, { backgroundColor: colors.savings }]}>
        <Button {...common} fullWidth title="Пополнить" variant="savings" />
        <Button {...common} fullWidth title="Потратить" variant="savingsSoft" />
      </View>
      <View style={[styles.panel, { backgroundColor: colors.goal }]}>
        <Button {...common} fullWidth title="Новая цель" variant="goal" />
        <Button {...common} fullWidth title="100" variant="goalSoft" />
      </View>

      <AppText variant="headline">По содержимому</AppText>
      <Button {...common} title="Записать расход" />
      <Button {...common} title="Потратить" variant="soft" size="small" />
      <Button {...common} title="Введите сумму" size="small" disabled />

      <AppText variant="headline">Длинный текст</AppText>
      <Button
        {...common}
        fullWidth
        title="Записать расход и сразу открыть список операций за этот месяц"
      />
      <Button
        {...common}
        title="Записать расход и сразу открыть список операций за этот месяц"
        variant="soft"
        size="small"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing['space-12'],
  },
  panel: {
    gap: spacing['space-12'],
    padding: spacing['space-16'],
    borderRadius: radius['r-sheet'],
  },
});

const section: DemoSection = { id: 'button', title: 'Button', Component: ButtonDemo };
export default section;
