import { useState } from 'react';
import type { TestInstance } from 'test-renderer';

import { ThemeSheet } from '@/components/profile/ThemeSheet';
import { AppText } from '@/components/ui/AppText';
import { setItem } from '@/lib/storage';
import { byRole, byText, flatStyle, press, renderUI } from '@/test-utils/render';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/lib/storage', () => ({
  getItem: async () => ({ ok: true, value: 'light' }),
  setItem: jest.fn(async () => true),
}));

const onClose = jest.fn();

function Host() {
  const [visible, setVisible] = useState(true);
  return (
    <>
      <AppText variant="body">Экран</AppText>
      <ThemeSheet
        visible={visible}
        onClose={() => {
          onClose();
          setVisible(false);
        }}
      />
    </>
  );
}

beforeEach(() => {
  onClose.mockClear();
  jest.mocked(setItem).mockClear();
});

const LABELS = ['Как в системе', 'Светлая', 'Тёмная'];
const rows = (container: TestInstance) =>
  byRole(container, 'button').filter(({ props }) => LABELS.includes(props.accessibilityLabel));
const chosen = (container: TestInstance) =>
  rows(container)
    .filter(({ props }) => props.accessibilityState?.selected)
    .map(({ props }) => props.accessibilityLabel);

test('три варианта, галочка у сохранённого; выбор применяется, запоминается и закрывает панель', async () => {
  const { container } = await renderUI(<Host />);
  const ink = () => flatStyle(byText(container, 'Экран')[0]).color;
  expect(rows(container).map(({ props }) => props.accessibilityLabel)).toEqual(LABELS);
  expect(chosen(container)).toEqual(['Светлая']);
  expect(ink()).toBe('#14211D');
  await press(rows(container)[2]);
  expect(ink()).toBe('#ECF2EF');
  expect(chosen(container)).toEqual(['Тёмная']);
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(jest.mocked(setItem).mock.calls).toEqual([['fintrack.theme', 'dark']]);
});

test('крестик ничего не меняет', async () => {
  const { container } = await renderUI(<Host />);
  await press(byRole(container, 'button').find((n) => n.props.accessibilityLabel === 'Закрыть')!);
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(chosen(container)).toEqual(['Светлая']);
  expect(setItem).not.toHaveBeenCalled();
});
