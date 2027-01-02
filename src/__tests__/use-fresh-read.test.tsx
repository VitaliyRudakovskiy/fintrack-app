import { act, useEffect } from 'react';

import { ApiError } from '@/api/client';
import { useFreshRead, type ReadFresh } from '@/components/operation/useFreshRead';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

const mockShow = jest.fn();
let mockFocused = true;
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused }));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbar: () => ({ show: mockShow }) }));

const KEY = ['проба'];
const load = jest.fn<Promise<string>, []>();
const onData = jest.fn();
let read: ReadFresh<string>;

function Probe() {
  const readFresh = useFreshRead({ queryKey: KEY, queryFn: () => load() });
  useEffect(() => {
    read = readFresh;
  });
  return null;
}

beforeEach(() => {
  jest.useFakeTimers();
  mockFocused = true;
  mockShow.mockClear();
  onData.mockClear();
  load.mockReset();
});

afterEach(() => {
  jest.useRealTimers();
});

const start = () => act(async () => void read(onData));

test('идущий запрос отменён: окно получает ответ нового чтения', async () => {
  const { client } = await renderScreen(<Probe />);
  const old = deferred<string>();
  load.mockReturnValueOnce(old.promise).mockResolvedValueOnce('новое');
  void client.prefetchQuery({ queryKey: KEY, queryFn: () => load() });
  await start();
  await act(async () => old.resolve('старое'));
  await wait(0);
  expect(load).toHaveBeenCalledTimes(2);
  expect(onData.mock.calls).toEqual([['новое']]);
  expect(client.getQueryData(KEY)).toBe('новое');
});

test('401: молчит, дальше решает вход', async () => {
  await renderScreen(<Probe />);
  load.mockRejectedValue(new ApiError(401, 'unauthorized'));
  await start();
  await wait(0);
  expect(mockShow).not.toHaveBeenCalled();
  expect(onData).not.toHaveBeenCalled();
});

test('не прочиталось после ухода с экрана: молчит', async () => {
  const { rerender } = await renderScreen(<Probe />);
  const reply = deferred<string>();
  load.mockReturnValue(reply.promise);
  await start();
  mockFocused = false;
  await rerender(<Probe />);
  await act(async () => reply.reject(new Error('нет сети')));
  await wait(0);
  expect(load).toHaveBeenCalledTimes(1);
  expect(mockShow).not.toHaveBeenCalled();
});

test('экран закрыт, пока читали: молчит и окна не открывает', async () => {
  const { rerender } = await renderScreen(<Probe />);
  const reply = deferred<string>();
  load.mockReturnValue(reply.promise);
  await start();
  await rerender(null);
  await act(async () => reply.resolve('поздно'));
  await wait(0);
  expect(load).toHaveBeenCalledTimes(1);
  expect(onData).not.toHaveBeenCalled();
});
