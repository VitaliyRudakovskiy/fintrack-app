import { router } from 'expo-router';

import { goBackOrHome } from '@/lib/navigation';

jest.mock('expo-router', () => ({
  router: { canGoBack: jest.fn(), back: jest.fn(), replace: jest.fn() },
}));

const canGoBack = jest.mocked(router.canGoBack);

beforeEach(() => {
  jest.clearAllMocks();
});

test('есть куда вернуться: назад', () => {
  canGoBack.mockReturnValue(true);
  goBackOrHome();
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(router.replace).not.toHaveBeenCalled();
});

test('прямая ссылка: «Главная»', () => {
  canGoBack.mockReturnValue(false);
  goBackOrHome();
  expect(router.replace).toHaveBeenCalledWith('/');
  expect(router.back).not.toHaveBeenCalled();
});
