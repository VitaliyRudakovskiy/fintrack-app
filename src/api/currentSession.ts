let session: object = {};

/** Метка сеанса: по ней ответ, пришедший после выхода, узнаёт, что он уже ничей. */
export const currentSession = (): object => session;

export function renewSession(): void {
  session = {};
}
