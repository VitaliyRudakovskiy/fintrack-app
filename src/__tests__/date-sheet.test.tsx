import type { TestInstance } from 'test-renderer';

import { DateSheet } from '@/components/operation/DateSheet';
import { byRole, press, renderUI } from '@/test-utils/render';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const onSelect = jest.fn();
const onClose = jest.fn();

beforeEach(() => {
  onSelect.mockClear();
  onClose.mockClear();
});

const show = async (value = '2026-12-30') =>
  (
    await renderUI(
      <DateSheet value={value} today="2026-12-30" visible onSelect={onSelect} onClose={onClose} />,
    )
  ).container;
const button = (container: TestInstance, label: string) =>
  byRole(container, 'button').find((node) => node.props.accessibilityLabel === label)!;
const state = (container: TestInstance, label: string) =>
  button(container, label).props.accessibilityState ?? {};

test.each([
  ['2026-12-30', true, false],
  ['2026-12-29', false, true],
  ['2026-12-27', false, false],
])('при дате %s выбраны «Сегодня»: %s, «Вчера»: %s', async (value, today, yesterday) => {
  const container = await show(value);
  expect(state(container, 'Сегодня, 30').selected === true).toBe(today);
  expect(state(container, 'Вчера, 29').selected === true).toBe(yesterday);
});

test.each([
  ['Сегодня, 30', null],
  ['30 декабря 2026', null],
  ['Вчера, 29', '2026-12-29'],
  ['27 декабря 2026', '2026-12-27'],
])('«%s»: выбор %s, панель закрыта', async (label, date) => {
  const container = await show('2026-12-28');
  await press(button(container, label));
  expect(onSelect.mock.calls).toEqual([[date]]);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('будущее недоступно, листание месяцев дату не меняет', async () => {
  const container = await show();
  expect(state(container, '31 декабря 2026').disabled).toBe(true);
  expect(state(container, 'Следующий месяц').disabled).toBe(true);
  await press(button(container, 'Предыдущий месяц'));
  expect(button(container, '30 ноября 2026')).toBeDefined();
  expect(onSelect).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
});
