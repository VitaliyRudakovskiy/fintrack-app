import { act } from 'react';
import type { TestInstance } from 'test-renderer';

import type { Profile } from '@/api/auth';
import { findPendingOperation } from '@/api/useMoneyMutation';
import { SignOut } from '@/components/profile/SignOut';
import type { PendingRead } from '@/lib/pendingOperationStorage';
import { byRole, byText, press } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

const mockLogout = jest.fn<Promise<void>, []>();
let mockMe: Profile | undefined;
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/api/session', () => ({ useSession: () => ({ logoutAndSignOut: mockLogout }) }));
jest.mock('@/api/useMe', () => ({ useMe: () => ({ data: mockMe }) }));
jest.mock('@/api/useMoneyMutation', () => ({ findPendingOperation: jest.fn() }));

const TITLE = 'Выйти из аккаунта?';
const WARNING = 'Последняя запись могла не сохраниться. Проверьте список операций.';
const find = jest.mocked(findPendingOperation);

beforeEach(() => {
  jest.useFakeTimers();
  mockMe = { id: 2 } as Profile;
  mockLogout.mockReset().mockResolvedValue(undefined);
  find.mockReset().mockResolvedValue({ status: 'empty' });
});

afterEach(() => {
  jest.useRealTimers();
});

const sees = (container: TestInstance, text: string) => byText(container, text).length > 0;
const button = (container: TestInstance, label: string) =>
  byRole(container, 'button')
    .filter((node) => node.props.accessibilityLabel === label)
    .at(-1)!;
async function tap(container: TestInstance, label: string) {
  await press(button(container, label));
  await wait(0);
}
async function ask() {
  const { container } = await renderScreen(<SignOut />);
  await tap(container, 'Выйти');
  return container;
}

test('окно без предупреждения; «Остаться» не выходит', async () => {
  const container = await ask();
  expect(find.mock.calls).toEqual([[2]]);
  expect(sees(container, TITLE)).toBe(true);
  expect(sees(container, WARNING)).toBe(false);
  // Пустой абзац оставил бы в окне лишний отступ.
  const empty = container.queryAll(({ type, children }) => type === 'Text' && !children.join(''));
  expect(empty).toHaveLength(0);
  await tap(container, 'Остаться');
  expect(sees(container, TITLE)).toBe(false);
  expect(mockLogout).not.toHaveBeenCalled();
});

test.each<[string, PendingRead]>([
  ['есть незавершённая', { status: 'ok' } as PendingRead],
  ['хранилище не читается', { status: 'unavailable' }],
])('%s: предупреждение', async (_name, read) => {
  find.mockResolvedValue(read);
  expect(sees(await ask(), WARNING)).toBe(true);
});

test('профиль не загружен: проверить запись нельзя, предупреждаем', async () => {
  mockMe = undefined;
  expect(sees(await ask(), WARNING)).toBe(true);
  expect(find).not.toHaveBeenCalled();
});

test('два нажатия: один выход; во время выхода окно не закрыть', async () => {
  const container = await ask();
  const reply = deferred<void>();
  mockLogout.mockReturnValue(reply.promise);
  const confirm = button(container, 'Выйти');
  await act(async () => {
    confirm.props.onClick({ nativeEvent: {} });
    confirm.props.onClick({ nativeEvent: {} });
  });
  await tap(container, 'Остаться');
  expect(sees(container, TITLE)).toBe(true);
  expect(mockLogout).toHaveBeenCalledTimes(1);
  await act(async () => reply.resolve());
});
