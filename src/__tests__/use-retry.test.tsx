import { act } from 'react';
import { createRoot } from 'test-renderer';

import { useRetry } from '@/api/useRetry';

const onRender = jest.fn<void, [ReturnType<typeof useRetry>]>();
const load = jest.fn<Promise<unknown>, []>();

function Probe() {
  onRender(useRetry(load));
  return null;
}
const now = () => onRender.mock.lastCall![0];

test('retrying держится до ответа, второй повтор в это время не начинается', async () => {
  let finish = () => {};
  load.mockImplementation(() => new Promise<void>((resolve) => (finish = resolve)));
  const root = createRoot();
  await act(async () => root.render(<Probe />));
  expect(now().retrying).toBe(false);

  await act(async () => {
    now().retry();
    now().retry();
  });
  expect(now().retrying).toBe(true);
  expect(load).toHaveBeenCalledTimes(1);

  await act(async () => finish());
  expect(now().retrying).toBe(false);
  await act(async () => now().retry());
  expect(load).toHaveBeenCalledTimes(2);
});
