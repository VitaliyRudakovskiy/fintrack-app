import { act, useEffect as mockUseEffect } from 'react';
import type { TestInstance } from 'test-renderer';

import { PeriodChip } from '@/components/period/PeriodChip';
import { PeriodProvider, usePeriod } from '@/lib/period';
import { byRole, byText, press, renderUI } from '@/test-utils/render';

let mockFocused = true;
jest.mock('expo-router', () => ({
  useIsFocused: () => mockFocused,
  useFocusEffect: (effect: () => void) => mockUseEffect(effect, [effect]),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const onPeriod = jest.fn<void, [ReturnType<typeof usePeriod>]>();
function Probe() {
  onPeriod(usePeriod());
  return null;
}
const range = () => {
  const { from, to } = onPeriod.mock.lastCall![0];
  return [from, to];
};

beforeEach(() => {
  mockFocused = true;
  jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z') });
});

afterEach(() => {
  jest.useRealTimers();
});

const BACKWARDS = 'Начало позже конца';
const DECEMBER = ['2026-12-01', '2026-12-31'];

const button = (container: TestInstance, label: string) => {
  const node = byRole(container, 'button').find((item) => item.props.accessibilityLabel === label);
  if (!node) throw new Error(`Нет кнопки «${label}»`);
  return node;
};
const has = (container: TestInstance, label: string) =>
  byRole(container, 'button').some((item) => item.props.accessibilityLabel === label);
const state = (container: TestInstance, label: string) =>
  button(container, label).props.accessibilityState ?? {};
const tap = async (container: TestInstance, ...labels: string[]) => {
  for (const label of labels) await press(button(container, label));
};
const screen = () => (
  <PeriodProvider>
    <PeriodChip />
    <Probe />
  </PeriodProvider>
);
const open = async (label = 'Декабрь') => {
  const { container } = await renderUI(screen());
  await tap(container, label);
  return container;
};

test('открывается на текущем периоде: год, месяц и даты', async () => {
  const container = await open();
  expect(byText(container, 'Период')).toHaveLength(1);
  expect(byText(container, '2026')).toHaveLength(1);
  expect(state(container, 'Дек')).toMatchObject({ selected: true });
  expect(state(container, 'Ноя')).toMatchObject({ selected: false });
  expect(has(container, 'С 1 декабря') && has(container, 'По 31 декабря')).toBe(true);
});

test('месяц применяется только кнопкой «Показать»', async () => {
  const container = await open();
  await tap(container, 'Ноя');
  expect(state(container, 'Ноя')).toMatchObject({ selected: true });
  expect(has(container, 'По 30 ноября')).toBe(true);
  expect(range()).toEqual(DECEMBER);
  await tap(container, 'Показать');
  expect(range()).toEqual(['2026-11-01', '2026-11-30']);
  expect(has(container, 'Ноябрь')).toBe(true);
});

test('текущий месяц снова следует за календарём', async () => {
  const container = await open();
  await tap(container, 'Ноя', 'Показать', 'Ноябрь', 'Дек', 'Показать');
  expect(range()).toEqual(DECEMBER);
  jest.setSystemTime(new Date('2027-01-02T10:00:00Z'));
  await act(async () => jest.advanceTimersByTime(60_000));
  expect(range()).toEqual(['2027-01-01', '2027-01-31']);
});

test('прошлый год: доступны все месяцы, вперёд дальше текущего года нельзя', async () => {
  const container = await open();
  expect(state(container, 'Следующий год')).toMatchObject({ disabled: true });
  await tap(container, 'Следующий год');
  expect(byText(container, '2026')).toHaveLength(1);
  await tap(container, 'Предыдущий год');
  expect(byText(container, '2025')).toHaveLength(1);
  // Черновик прежний: подсвечивать декабрь 2025 нечего.
  expect(state(container, 'Дек')).toMatchObject({ selected: false });
  expect(has(container, 'С 1 декабря')).toBe(true);
  await tap(container, 'Фев', 'Показать');
  expect(range()).toEqual(['2025-02-01', '2025-02-28']);
  expect(has(container, 'Февраль 2025')).toBe(true);
});

test('будущие месяцы недоступны', async () => {
  jest.setSystemTime(new Date('2026-10-05T10:00:00Z'));
  const container = await open('Октябрь');
  expect(state(container, 'Окт').disabled).not.toBe(true);
  for (const month of ['Ноя', 'Дек']) {
    expect(state(container, month)).toMatchObject({ disabled: true });
  }
  await tap(container, 'По 31 октября');
  expect(state(container, 'Следующий месяц')).toMatchObject({ disabled: true });
});

test('свои даты: календарь вместо сетки, после выбора возврат', async () => {
  const container = await open();
  await tap(container, 'С 1 декабря');
  expect(has(container, 'Дек') || has(container, 'Показать')).toBe(false);
  await tap(container, '10 декабря 2026');
  expect(state(container, 'Дек')).toMatchObject({ selected: false });
  await tap(container, 'По 31 декабря', '10 декабря 2026', 'Показать');
  expect(range()).toEqual(['2026-12-10', '2026-12-10']);
});

test('обратные даты: пояснение и неактивная кнопка, исправление всё снимает', async () => {
  const container = await open();
  await tap(container, 'По 31 декабря', 'Предыдущий месяц', '20 ноября 2026');
  expect(byText(container, BACKWARDS)).toHaveLength(1);
  expect(byRole(container, 'alert')).toHaveLength(1);
  expect(state(container, 'Показать')).toMatchObject({ disabled: true });
  await tap(container, 'С 1 декабря', 'Предыдущий месяц', '1 ноября 2026');
  expect(byText(container, BACKWARDS)).toHaveLength(0);
  await tap(container, 'Показать');
  expect(range()).toEqual(['2026-11-01', '2026-11-20']);
  expect(has(container, '1–20 ноя')).toBe(true);
});

test.each([
  ['крестик', (container: TestInstance) => tap(container, 'Закрыть')],
  [
    'фон',
    async (container: TestInstance) => {
      const [scrim] = container.queryAll((node) => node.props.testID === 'sheet-scrim');
      await act(async () => scrim.props.onResponderRelease());
    },
  ],
])('%s закрывает без изменений, следующее открытие начинается заново', async (_name, close) => {
  const container = await open();
  await tap(container, 'Предыдущий год', 'Янв', 'С 1 января 2025');
  await close(container);
  expect(range()).toEqual(DECEMBER);
  await tap(container, 'Декабрь');
  expect(byText(container, '2026')).toHaveLength(1);
  expect(state(container, 'Дек')).toMatchObject({ selected: true });
});

test.each([
  ['сетка', []],
  ['календарь', ['С 1 ноября']],
])('ушли на другой раздел (%s): панель закрыта, период прежний', async (_name, labels) => {
  const { container, rerender } = await renderUI(screen());
  await tap(container, 'Декабрь', 'Ноя', ...labels);
  mockFocused = false;
  await rerender(screen());
  await act(async () => jest.advanceTimersByTime(1000));
  expect(byText(container, 'Период')).toHaveLength(0);

  mockFocused = true;
  await rerender(screen());
  expect(byText(container, 'Период')).toHaveLength(0);
  expect(range()).toEqual(DECEMBER);
  await tap(container, 'Декабрь');
  expect(state(container, 'Дек')).toMatchObject({ selected: true });
});
