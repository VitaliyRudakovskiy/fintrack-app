import { act } from 'react';
import { cancelAnimation, useReducedMotion } from 'react-native-reanimated';
import type { TestInstance } from 'test-renderer';

import { Skeleton, SkeletonRows } from '@/components/ui/Skeleton';
import { byRole, flatStyle, renderUI } from '@/test-utils/render';

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return {
    ...actual,
    __esModule: true,
    useReducedMotion: jest.fn(() => false),
    cancelAnimation: jest.fn(actual.cancelAnimation),
  };
});

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.mocked(useReducedMotion).mockReturnValue(false);
  jest.useRealTimers();
});

const opacity = (container: TestInstance) =>
  byRole(container, 'progressbar')[0].props.jestAnimatedStyle.value.opacity;
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

test.each([64, 56])('строки ровно по %i без промежутков', async (rowHeight) => {
  const { container } = await renderUI(<SkeletonRows count={3} rowHeight={rowHeight} />);
  const [group] = byRole(container, 'progressbar');
  const rows = group.children as TestInstance[];
  expect(rows.map((row) => flatStyle(row).height)).toEqual([rowHeight, rowHeight, rowHeight]);
  expect(flatStyle(group)).not.toHaveProperty('gap');
  rows.forEach((row) => {
    expect(flatStyle(row.children[0] as TestInstance)).toMatchObject({
      height: rowHeight - 16,
      borderRadius: 14,
      backgroundColor: '#E7ECE9',
    });
  });
});

test('строки озвучиваются одной подписью', async () => {
  const { container } = await renderUI(<SkeletonRows count={5} rowHeight={64} />);
  const spoken = container.queryAll(
    (node) => node.props.accessible === true || node.props['aria-label'] !== undefined,
  );
  expect(spoken).toHaveLength(1);
  expect(spoken[0].props).toMatchObject({
    accessible: true,
    role: 'progressbar',
    'aria-label': 'Загрузка',
  });
});

test.each([
  ['surface', '#E7ECE9'],
  ['personal', '#FFFFFF24'],
  ['savings', '#2E220521'],
  ['goal', '#11293E1A'],
] as const)('тон %s', async (tone, backgroundColor) => {
  const { container } = await renderUI(<Skeleton tone={tone} height={20} />);
  expect(flatStyle(byRole(container, 'progressbar')[0])).toMatchObject({
    width: '100%',
    height: 20,
    borderRadius: 8,
    backgroundColor,
  });
});

test('мерцает от 1 до 0,5 и обратно', async () => {
  const { container } = await renderUI(<Skeleton height={20} />);
  await wait(816);
  expect(opacity(container)).toBeCloseTo(0.5, 1);
  await wait(800);
  expect(opacity(container)).toBeCloseTo(1, 1);
  await wait(800);
  expect(opacity(container)).toBeCloseTo(0.5, 1);
});

test('при отключённых анимациях не мерцает', async () => {
  jest.mocked(useReducedMotion).mockReturnValue(true);
  const { container } = await renderUI(<Skeleton height={20} />);
  for (let step = 0; step < 6; step += 1) {
    await wait(300);
    expect(opacity(container)).toBe(1);
  }
});

test('после ухода с экрана анимация останавливается', async () => {
  const cancel = jest.mocked(cancelAnimation);
  cancel.mockClear();
  const { rerender } = await renderUI(<Skeleton height={20} />);
  await wait(100);
  expect(cancel).not.toHaveBeenCalled();
  await rerender(null);
  expect(cancel).toHaveBeenCalledTimes(1);
});
