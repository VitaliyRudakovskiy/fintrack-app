import { focusManager } from '@tanstack/react-query';
import { act, useEffect as mockUseEffect } from 'react';
import { createRoot } from 'test-renderer';

import { useToday } from '@/lib/useToday';

let onScreenFocus: () => void;
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => {
    mockUseEffect(() => {
      onScreenFocus = effect;
      effect();
    }, [effect]);
  },
}));

const onRender = jest.fn<void, [string]>();
function Probe() {
  onRender(useToday());
  return null;
}
const shown = () => onRender.mock.lastCall?.[0];

/** 45 секунд до полуночи в Минске. */
const BEFORE_MIDNIGHT = '2026-12-31T20:59:15Z';
const AFTER_MIDNIGHT = '2026-12-31T21:00:01Z';

let root: ReturnType<typeof createRoot>;

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(BEFORE_MIDNIGHT) });
  root = createRoot();
  await act(async () => root.render(<Probe />));
  expect(shown()).toBe('2026-12-31');
});

afterEach(async () => {
  await act(async () => root.unmount());
  focusManager.setFocused(undefined);
  jest.useRealTimers();
});

test('после полуночи по Минску меняется сама за минуту', async () => {
  await act(async () => jest.advanceTimersByTime(60_000));
  expect(shown()).toBe('2027-01-01');
});

test('возврат в приложение не ждёт минуты', async () => {
  jest.setSystemTime(new Date(AFTER_MIDNIGHT));
  await act(async () => focusManager.setFocused(true));
  expect(shown()).toBe('2027-01-01');
});

test('возврат на экран не ждёт минуты', async () => {
  jest.setSystemTime(new Date(AFTER_MIDNIGHT));
  await act(async () => onScreenFocus());
  expect(shown()).toBe('2027-01-01');
});

test('закрытый экран таймеров не оставляет', async () => {
  await act(async () => root.unmount());
  // Разовые задачи самого React; интервал экрана пережил бы этот шаг.
  jest.advanceTimersByTime(0);
  expect(jest.getTimerCount()).toBe(0);
});
