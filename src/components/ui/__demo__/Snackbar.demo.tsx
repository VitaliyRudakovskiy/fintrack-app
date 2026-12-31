import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useSnackbar, useSnackbarOffset } from '@/components/ui/Snackbar';
import { spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import type { DemoSection } from './types';

const MENU_HEIGHT = 84;
const REQUEST_MS = 2000;

const request = () => new Promise((resolve) => setTimeout(resolve, REQUEST_MS));

function Menu() {
  const { colors } = useTheme();
  useSnackbarOffset(MENU_HEIGHT);

  return (
    <View
      testID="demo-menu"
      style={[styles.menu, { backgroundColor: colors.surface, borderTopColor: colors.line }]}
    >
      <AppText variant="tab" color="ink-3">
        Меню 84
      </AppText>
    </View>
  );
}

function SnackbarDemo() {
  const { show, hide } = useSnackbar();
  const [menu, setMenu] = useState(false);
  const [calls, setCalls] = useState(0);
  const count = () => setCalls((value) => value + 1);

  const cases = [
    {
      title: 'С отменой',
      onPress: () =>
        show({
          tone: 'success',
          message: 'Расход записан',
          actionLabel: 'Отменить',
          onAction: count,
        }),
    },
    {
      title: 'Ошибка без действия',
      onPress: () => show({ tone: 'error', message: 'Не удалось отменить' }),
    },
    {
      title: 'Долгое действие',
      onPress: () =>
        show({
          tone: 'success',
          message: 'Записано: Продукты, 42,70',
          actionLabel: 'Отменить',
          onAction: () => {
            count();
            return request();
          },
        }),
    },
    {
      title: 'Действие с отказом',
      onPress: () =>
        show({
          tone: 'success',
          message: 'Записано: Кафе, 18,40',
          actionLabel: 'Отменить',
          onAction: () => {
            count();
            return request().then(() => Promise.reject(new Error('отказ')));
          },
        }),
    },
    {
      title: 'Длинный текст',
      onPress: () =>
        show({
          tone: 'success',
          message: 'Записано: Подарок маме на день рождения, из общей копилки, 1 284,50',
          actionLabel: 'Отменить',
          onAction: count,
        }),
    },
    { title: 'Скрыть', onPress: hide },
    { title: menu ? 'Без меню' : 'С меню', onPress: () => setMenu(!menu) },
  ];

  return (
    <View style={styles.full}>
      <View style={styles.list}>
        {cases.map(({ title, onPress }) => (
          <Button key={title} title={title} size="small" variant="soft" onPress={onPress} />
        ))}
        <AppText variant="body">{`Действие вызвано раз: ${calls}`}</AppText>
      </View>
      {menu ? <Menu /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  full: {
    flex: 1,
    justifyContent: 'space-between',
  },
  list: {
    gap: spacing['space-8'],
    padding: spacing['space-20'],
  },
  menu: {
    height: MENU_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});

const section: DemoSection = {
  id: 'snackbar',
  title: 'Snackbar',
  Component: SnackbarDemo,
  layout: 'full',
};
export default section;
