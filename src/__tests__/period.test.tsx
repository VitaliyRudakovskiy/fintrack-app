import { focusManager } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot } from 'test-renderer';

import { PeriodProvider, usePeriod } from '@/lib/period';

type PeriodValue = ReturnType<typeof usePeriod>;

const onRender = jest.fn<void, [index: number, period: PeriodValue]>();
let root: ReturnType<typeof createRoot>;

function Probe({ index }: { index: number }) {
  onRender(index, usePeriod());
  return null;
}

async function start(now: string) {
  jest.setSystemTime(new Date(now));
  root = createRoot();
  await act(async () =>
    root.render(
      <PeriodProvider>
        <Probe index={0} />
        <Probe index={1} />
      </PeriodProvider>,
    ),
  );
}

const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const period = (index = 0): PeriodValue =>
  onRender.mock.calls.findLast(([probe]) => probe === index)![1];
const shown = () => {
  const { from, to, label } = period();
  return [from, to, label];
};
const setMonth = (year: number, month: number) => act(async () => period().setMonth(year, month));
async function setRange(from: string, to: string) {
  let accepted: boolean | undefined;
  await act(async () => {
    accepted = period().setRange(from, to);
  });
  return accepted;
}

const DECEMBER = ['2026-12-01', '2026-12-31', 'Декабрь'];
const JANUARY = ['2027-01-01', '2027-01-31', 'Январь'];
/** 45 секунд до полуночи в Минске. */
const BEFORE_MIDNIGHT = '2026-12-31T20:59:15Z';

beforeEach(() => {
  jest.useFakeTimers();
  onRender.mockClear();
});

afterEach(async () => {
  await act(async () => root.unmount());
  focusManager.setFocused(undefined);
  jest.useRealTimers();
});

test.each([
  ['2026-12-31T20:59:59Z', DECEMBER],
  ['2026-12-31T21:30:00Z', JANUARY],
])('в %s по умолчанию месяц по Минску', async (now, expected) => {
  await start(now);
  expect(shown()).toEqual(expected);
});

test.each([
  ['2026-12-31', ['2026-12-10', '2026-12-31', '10–31 дек']],
  ['2026-12-09', DECEMBER],
  ['2026-11-30', ['2026-11-01', '2026-11-30', 'Ноябрь']],
  ['2025-12-20', ['2025-12-01', '2025-12-31', 'Декабрь 2025']],
  ['', ['2026-12-10', '2026-12-31', '10–31 дек']],
  ['2026-02-31', ['2026-12-10', '2026-12-31', '10–31 дек']],
])('показать день «%s»: %j', async (date, expected) => {
  await start('2026-12-15T10:00:00Z');
  await setRange('2026-12-10', '2026-12-31');
  await act(async () => period().showDate(date));
  expect(shown()).toEqual(expected);
});

test('месяц целиком', async () => {
  await start('2026-12-15T10:00:00Z');
  await setMonth(2026, 2);
  expect(shown()).toEqual(['2026-02-01', '2026-02-28', 'Февраль']);
  await setMonth(2024, 2);
  expect(shown()).toEqual(['2024-02-01', '2024-02-29', 'Февраль 2024']);
});

test.each([
  ['2026-12-01', '2026-12-15', '1–15 дек'],
  ['2026-11-28', '2026-12-05', '28 ноя – 5 дек'],
  ['2026-12-07', '2026-12-07', '7 дек'],
])('свои даты %s…%s: «%s»', async (from, to, label) => {
  await start('2026-12-15T10:00:00Z');
  expect(await setRange(from, to)).toBe(true);
  expect(shown()).toEqual([from, to, label]);
});

test.each([
  ['2026-12-15', '2026-12-01'],
  ['15.12.2026', '2026-12-31'],
  ['2026-12-01', ''],
  ['2026-02-01', '2026-02-31'],
  ['2026-12-01', '2026-13-01'],
])('даты %s…%s не принимаются, период прежний', async (from, to) => {
  await start('2026-12-15T10:00:00Z');
  await setRange('2026-12-03', '2026-12-04');
  expect(await setRange(from, to)).toBe(false);
  expect(shown()).toEqual(['2026-12-03', '2026-12-04', '3–4 дек']);
});

describe('смена месяца при открытом приложении', () => {
  test('период без изменений становится новым месяцем не позже чем через минуту', async () => {
    await start(BEFORE_MIDNIGHT);
    await wait(44_000);
    expect(shown()).toEqual(DECEMBER);
    await wait(61_000);
    expect(shown()).toEqual(JANUARY);
  });

  test('при возврате в приложение сразу', async () => {
    await start(BEFORE_MIDNIGHT);
    await act(async () => focusManager.setFocused(false));
    jest.setSystemTime(new Date('2027-01-01T06:00:00Z'));
    await act(async () => focusManager.setFocused(true));
    expect(shown()).toEqual(JANUARY);
  });

  test('выбранный прошлый месяц и свои даты остаются', async () => {
    await start(BEFORE_MIDNIGHT);
    await setMonth(2026, 11);
    await wait(120_000);
    // Год в подписи появился: текущий теперь 2027.
    expect(shown()).toEqual(['2026-11-01', '2026-11-30', 'Ноябрь 2026']);

    await setRange('2026-12-01', '2026-12-31');
    await wait(120_000);
    expect(shown()).toEqual(['2026-12-01', '2026-12-31', 'Декабрь 2026']);
  });

  test('после возврата к текущему месяцу период снова меняется вместе с ним', async () => {
    await start(BEFORE_MIDNIGHT);
    await setMonth(2026, 11);
    await setMonth(2026, 12);
    expect(shown()).toEqual(DECEMBER);
    await wait(120_000);
    expect(shown()).toEqual(JANUARY);
  });

  test('текущий месяц сверяется с часами, а не с последней проверкой', async () => {
    await start(BEFORE_MIDNIGHT);
    jest.setSystemTime(new Date('2026-12-31T21:00:05Z'));
    await setMonth(2027, 1);
    expect(shown()).toEqual(JANUARY);
    jest.setSystemTime(new Date('2027-01-31T21:00:05Z'));
    await wait(60_000);
    expect(shown()).toEqual(['2027-02-01', '2027-02-28', 'Февраль']);
  });
});

test('два экрана видят один период', async () => {
  await start('2026-12-15T10:00:00Z');
  await setRange('2026-12-01', '2026-12-15');
  expect(period(1)).toBe(period(0));
});

test('пока дата не сменилась, экраны не перерисовываются; после размонтирования таймера нет', async () => {
  const setTimer = jest.spyOn(globalThis, 'setInterval');
  const clearTimer = jest.spyOn(globalThis, 'clearInterval');
  await start('2026-12-15T10:00:00Z');
  onRender.mockClear();
  await wait(10 * 60_000);
  expect(onRender).not.toHaveBeenCalled();
  expect(focusManager.hasListeners()).toBe(true);

  await act(async () => root.render(<></>));
  expect(clearTimer.mock.calls).toEqual(setTimer.mock.results.map(({ value }) => [value]));
  expect(setTimer).toHaveBeenCalledTimes(1);
  expect(focusManager.hasListeners()).toBe(false);
});

test('вне провайдера usePeriod бросает ошибку', async () => {
  root = createRoot();
  const render = async () => {
    await act(async () => root.render(<Probe index={0} />));
  };
  await expect(render()).rejects.toThrow('usePeriod вызван вне PeriodProvider');
});
