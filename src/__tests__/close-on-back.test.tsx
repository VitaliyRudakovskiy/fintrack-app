import { act, type ComponentProps } from 'react';
import { Text } from 'react-native';

import { UnknownResultDialog } from '@/components/operation/UnknownResultDialog';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { holdBack } from '@/lib/backSteps';
import { renderUI } from '@/test-utils/render';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/lib/backSteps', () => ({ holdBack: jest.fn() }));

const release = jest.fn();
const hold = jest.mocked(holdBack);
/** Браузер просит закрыть верхнее окно. */
const back = () => act(async () => hold.mock.lastCall?.[0]());

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  hold.mockReturnValue(release);
});

afterEach(() => {
  jest.useRealTimers();
});

const onClose = jest.fn();
const sheet = (visible: boolean, close = onClose) => (
  <BottomSheet visible={visible} onClose={close} title="Когда">
    <Text>Календарь</Text>
  </BottomSheet>
);

test('панель держит шаг, пока открыта, и отпускает его сразу при закрытии', async () => {
  const { rerender } = await renderUI(sheet(false));
  expect(hold).not.toHaveBeenCalled();
  await rerender(sheet(true));
  expect(hold).toHaveBeenCalledTimes(1);

  const latest = jest.fn();
  await rerender(sheet(true, latest));
  await back();
  expect([onClose, latest].map((close) => close.mock.calls.length)).toEqual([0, 1]);
  expect([hold.mock.calls.length, release.mock.calls.length]).toEqual([1, 0]);

  await rerender(sheet(false, latest));
  expect(release).toHaveBeenCalledTimes(1);
});

const onConfirm = jest.fn();
const onCancel = jest.fn();
const onDismiss = jest.fn();
const dialog = (props: Partial<ComponentProps<typeof ConfirmDialog>> = {}) => (
  <ConfirmDialog
    visible
    title="Удалить операцию?"
    message="Вернуть её будет нельзя."
    confirmLabel="Удалить"
    confirmVariant="danger"
    cancelLabel="Оставить"
    onConfirm={onConfirm}
    onCancel={onCancel}
    {...props}
  />
);

test('окно: «Назад» отменяет, но не во время запроса', async () => {
  const { rerender } = await renderUI(dialog());
  await back();
  expect(onCancel).toHaveBeenCalledTimes(1);
  await rerender(dialog({ loading: true }));
  await back();
  expect(onCancel).toHaveBeenCalledTimes(1);
  await rerender(dialog({ onDismiss }));
  await back();
  expect([onDismiss, onCancel, onConfirm].map((call) => call.mock.calls.length)).toEqual([1, 1, 0]);
  await rerender(dialog({ visible: false }));
  expect(release).toHaveBeenCalledTimes(1);
});

// Форма под ним заперта сама: со своим шагом «Назад» закрыл бы окно и открыл его снова.
test('окно неизвестного результата шага не держит', async () => {
  await renderUI(
    <UnknownResultDialog
      visible
      type="expense"
      onRepeat={jest.fn()}
      onOpenList={jest.fn()}
      onDismiss={onDismiss}
      failed={false}
    />,
  );
  expect(hold).not.toHaveBeenCalled();
});
