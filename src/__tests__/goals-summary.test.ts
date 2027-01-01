import type { Goal } from '@/api/goals';
import { goalsSummary } from '@/components/home/goalsSummary';

const goal = (current_cents: number, status: Goal['status'] = 'active') =>
  ({ current_cents, status }) as Goal;
const goals = (count: number) => Array.from({ length: count }, () => goal(100));

test.each([
  [1, '1 цель'],
  [2, '2 цели'],
  [4, '4 цели'],
  [5, '5 целей'],
  [11, '11 целей'],
  [21, '21 цель'],
])('%d: «%s»', (count, label) => {
  expect(goalsSummary(goals(count))).toEqual({ label, cents: count * 100 });
});

test('закрытые цели не входят ни в счёт, ни в сумму', () => {
  const list = [goal(230000), goal(999, 'archived'), goal(178000)];
  expect(goalsSummary(list)).toEqual({ label: '2 цели', cents: 408000 });
});

test('новые цели без денег: сумма ноль, а не пропуск', () => {
  expect(goalsSummary([goal(0)])).toEqual({ label: '1 цель', cents: 0 });
});

test.each([[[]], [[goal(500, 'archived')]]])('активных нет', (list: Goal[]) => {
  expect(goalsSummary(list)).toEqual({ label: 'Целей пока нет', cents: null });
});
