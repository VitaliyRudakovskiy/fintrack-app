import { AndroidHaptics, performAndroidHapticsAsync } from 'expo-haptics';

import { tapFeedback } from '@/lib/haptics.android';

jest.mock('expo-haptics', () => ({
  AndroidHaptics: { Keyboard_Tap: 'keyboard-tap' },
  performAndroidHapticsAsync: jest.fn(async () => {}),
}));

const perform = jest.mocked(performAndroidHapticsAsync);

test('нажатие вызывает лёгкую вибрацию клавиши', () => {
  tapFeedback();
  expect(perform.mock.calls).toEqual([[AndroidHaptics.Keyboard_Tap]]);
});

test('ошибка вибрации не выходит наружу', async () => {
  const rejected = Promise.reject(new Error('нет вибромотора'));
  const handled = jest.spyOn(rejected, 'catch');
  perform.mockReturnValueOnce(rejected);
  expect(tapFeedback).not.toThrow();
  expect(handled).toHaveBeenCalledTimes(1);
  await expect(handled.mock.results[0].value).resolves.toBeUndefined();
});
