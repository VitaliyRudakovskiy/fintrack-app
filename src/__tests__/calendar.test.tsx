import type { ComponentProps } from 'react';
import type { TestInstance } from 'test-renderer';

import { Calendar } from '@/components/ui/Calendar';
import { byRole, byText, flatStyle, press, renderUI } from '@/test-utils/render';

const onChange = jest.fn();

beforeEach(() => {
  onChange.mockClear();
});

const calendar = (props: Partial<ComponentProps<typeof Calendar>> = {}) => (
  <Calendar value="2026-12-30" onChange={onChange} {...props} />
);

const button = (container: TestInstance, label: string) =>
  byRole(container, 'button').find((node) =>
    [node.props['aria-label'], node.props.accessibilityLabel].includes(label),
  )!;
const isDisabled = (node: TestInstance) => node.props.accessibilityState?.disabled === true;
const isSelected = (node: TestInstance) => node.props.accessibilityState?.selected === true;
const previous = (container: TestInstance) => button(container, 'Предыдущий месяц');
const next = (container: TestInstance) => button(container, 'Следующий месяц');

test('месяц значения, дни недели с понедельника, у каждого дня полная дата', async () => {
  const { container } = await renderUI(calendar());
  expect(byText(container, 'Декабрь 2026')).toHaveLength(1);
  const names = container
    .queryAll((node) => /^(Пн|Вт|Ср|Чт|Пт|Сб|Вс)$/.test(String(node.children[0])))
    .map((node) => node.children[0]);
  expect(names).toEqual(['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']);
  // 31 день и две стрелки: пустых мест среди кнопок нет.
  expect(byRole(container, 'button')).toHaveLength(33);
  for (let day = 1; day <= 31; day += 1) {
    expect(button(container, `${day} декабря 2026`)).toBeDefined();
  }
});

test('новый месяц объявляется при перелистывании', async () => {
  const { container } = await renderUI(calendar());
  const live = () =>
    container.queryAll((node) => node.props['aria-live'] === 'polite');
  expect(live()).toHaveLength(1);
  const [area] = live();
  await press(previous(container));
  // Та же область: заново созданную браузеры не объявляют.
  expect(live()).toEqual([area]);
  expect(byText(area, 'Ноябрь 2026')).toHaveLength(1);
});

test('выбран ровно один день, он в круге', async () => {
  const { container } = await renderUI(calendar());
  const selected = byRole(container, 'button').filter(isSelected);
  expect(selected).toEqual([button(container, '30 декабря 2026')]);
  expect(flatStyle(selected[0].children[0] as TestInstance)).toMatchObject({
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1B4D3E',
  });
  expect(flatStyle(byText(selected[0], '30')[0]).color).toBe('#FFFFFF');
});

test('границы доступны, дни за ними нет', async () => {
  const { container } = await renderUI(
    calendar({ value: '2026-11-15', minDate: '2026-11-10', maxDate: '2026-11-20' }),
  );
  for (const day of [9, 21]) {
    const node = button(container, `${day} ноября 2026`);
    expect(isDisabled(node)).toBe(true);
    await press(node);
  }
  expect(onChange).not.toHaveBeenCalled();
  for (const day of [10, 20]) await press(button(container, `${day} ноября 2026`));
  expect(onChange.mock.calls).toEqual([['2026-11-10'], ['2026-11-20']]);
});

test('стрелки листают через границу года', async () => {
  const { container } = await renderUI(calendar());
  await press(next(container));
  expect(byText(container, 'Январь 2027')).toHaveLength(1);
  await press(button(container, '1 января 2027'));
  expect(onChange.mock.calls).toEqual([['2027-01-01']]);
  await press(previous(container));
  expect(byText(container, 'Декабрь 2026')).toHaveLength(1);
});

type Props = Partial<ComponentProps<typeof Calendar>>;

test.each<[name: string, props: Props, back: boolean, forward: boolean]>([
  ['без границ', {}, false, false],
  ['maxDate в этом месяце', { maxDate: '2026-12-31' }, false, true],
  ['maxDate 1 января', { maxDate: '2027-01-01' }, false, false],
  ['minDate в этом месяце', { minDate: '2026-12-01' }, true, false],
  ['minDate 30 ноября', { minDate: '2026-11-30' }, false, false],
  ['январь, minDate 1 января', { value: '2027-01-10', minDate: '2027-01-01' }, true, false],
  ['январь, minDate 31 декабря', { value: '2027-01-10', minDate: '2026-12-31' }, false, false],
  // Иначе с месяца за границей нельзя вернуться.
  ['значение позже maxDate', { value: '2027-03-01', maxDate: '2026-12-31' }, false, true],
])('стрелки: %s', async (_name, props, back, forward) => {
  const { container } = await renderUI(calendar(props));
  expect([isDisabled(previous(container)), isDisabled(next(container))]).toEqual([back, forward]);
});

test.each([
  ['вперёд', { maxDate: '2027-01-31' }, next, 'Январь 2027'],
  ['назад', { minDate: '2026-11-01' }, previous, 'Ноябрь 2026'],
] as const)(
  'стрелка %s, дошедшая до границы, не листает дальше и остаётся в фокусе',
  async (_name, limit, arrow, last) => {
    const { container } = await renderUI(calendar(limit));
    await press(arrow(container));
    expect(byText(container, last)).toHaveLength(1);
    expect(isDisabled(arrow(container))).toBe(true);
    // Настоящий disabled в вебе снял бы фокус.
    expect(arrow(container).props.onStartShouldSetResponder()).toBe(true);
    await press(arrow(container));
    expect(byText(container, last)).toHaveLength(1);
  },
);

test('новое значение открывает свой месяц, прежнее не сбивает листание', async () => {
  const { container, rerender } = await renderUI(calendar());
  await press(previous(container));
  await rerender(calendar());
  expect(byText(container, 'Ноябрь 2026')).toHaveLength(1);
  await rerender(calendar({ value: '2027-02-14' }));
  expect(byText(container, 'Февраль 2027')).toHaveLength(1);
});
