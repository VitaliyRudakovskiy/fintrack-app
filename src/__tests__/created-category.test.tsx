import { act, useEffect as mockUseEffect } from 'react';
import { createRoot } from 'test-renderer';

import {
  clearCreatedCategory,
  publishCreatedCategory,
  useCreatedCategory,
} from '@/lib/createdCategory';

let mockFocused = 0;
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => mockUseEffect(effect, [effect, mockFocused]),
}));

const onCreated = jest.fn();
function Probe() {
  useCreatedCategory(onCreated);
  return null;
}
let root: ReturnType<typeof createRoot>;
const focus = () => {
  mockFocused += 1;
  return act(async () => root.render(<Probe />));
};
const CATEGORY = { id: 12, type: 'expense' } as const;

beforeEach(() => {
  onCreated.mockClear();
  clearCreatedCategory();
  root = createRoot();
});
afterEach(() => act(async () => root.unmount()));

test('прежний экран получает категорию один раз', async () => {
  await focus();
  publishCreatedCategory({ ...CATEGORY, name: 'Кафе' } as never);
  await focus();
  await focus();
  expect(onCreated.mock.calls).toEqual([[CATEGORY]]);
});

test('новый экран категорию, созданную до него, не получает', async () => {
  publishCreatedCategory(CATEGORY);
  await focus();
  await focus();
  expect(onCreated).not.toHaveBeenCalled();
});

test('очищенную категорию никто не получает', async () => {
  await focus();
  publishCreatedCategory(CATEGORY);
  clearCreatedCategory();
  await focus();
  expect(onCreated).not.toHaveBeenCalled();
});
