import { router } from 'expo-router';

/** Назад, а если экран открыт по прямой ссылке, на «Главную». */
export function goBackOrHome(): void {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace('/');
  }
}
