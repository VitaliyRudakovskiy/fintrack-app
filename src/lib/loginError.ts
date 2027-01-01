import { ApiError, NoResponseError } from '@/api/client';

export type LoginError = { message: string; icon: 'warning-circle' | 'wifi-slash' };

/** Что показать после неудачного входа. Сам объект ошибки в логи не писать. */
export function loginError(error: unknown): LoginError {
  // 401 только в формате API: чужая страница с этим статусом про пароль ничего не говорит.
  if (error instanceof ApiError && error.status === 401) {
    return { message: 'Неверный логин или пароль', icon: 'warning-circle' };
  }
  // Лимит может ответить и хостинг, без тела API.
  if ((error instanceof ApiError || error instanceof NoResponseError) && error.status === 429) {
    return { message: 'Слишком много попыток. Подождите минуту', icon: 'warning-circle' };
  }
  if (error instanceof NoResponseError && error.reason !== 'bad_response') {
    return { message: 'Нет связи с сервером. Проверьте интернет', icon: 'wifi-slash' };
  }
  return { message: 'Не удалось войти. Попробуйте ещё раз', icon: 'warning-circle' };
}
