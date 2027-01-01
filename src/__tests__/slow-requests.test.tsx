import { useQuery } from '@tanstack/react-query';
import { act } from 'react';

import { request } from '@/api/client';
import { SLOW_AFTER_MS, useSlowFirstLoad } from '@/api/slowRequests';
import { AppText } from '@/components/ui/AppText';
import { byText } from '@/test-utils/render';
import { deferred, renderScreen, wait } from '@/test-utils/screen';

const fetchMock = jest.fn<Promise<Response>, []>();
const realFetch = globalThis.fetch;
const realAddress = process.env.EXPO_PUBLIC_API_URL;
const SLOW = 'медленно';
const answer = { status: 200, text: async () => '{}' } as unknown as Response;

beforeEach(() => {
  jest.useFakeTimers();
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  process.env.EXPO_PUBLIC_API_URL = 'http://host';
});

afterEach(() => {
  globalThis.fetch = realFetch;
  process.env.EXPO_PUBLIC_API_URL = realAddress;
  jest.useRealTimers();
});

function Probe({ name }: { name: string }) {
  useQuery({ queryKey: [name], queryFn: ({ signal }) => request('GET', `/${name}`, { signal }) });
  return null;
}

function Screen() {
  const slow = useSlowFirstLoad([['first'], ['second']]);
  return slow ? <AppText variant="label">{SLOW}</AppText> : null;
}

const show = (...names: string[]) =>
  renderScreen(
    <>
      {names.map((name) => (
        <Probe key={name} name={name} />
      ))}
      <Screen />
    </>,
  );
type View = Awaited<ReturnType<typeof show>>;
const isSlow = ({ container }: View) => byText(container, SLOW).length > 0;

test('сообщение ровно через три секунды и до ответа', async () => {
  const slow = deferred<Response>();
  fetchMock.mockReturnValue(slow.promise);
  const view = await show('first');
  await wait(SLOW_AFTER_MS - 1);
  expect(isSlow(view)).toBe(false);
  await wait(1);
  expect(isSlow(view)).toBe(true);
  await act(async () => slow.resolve(answer));
  await wait(0);
  expect(isSlow(view)).toBe(false);
});

test('быстрый ответ: сообщения нет, таймер снят', async () => {
  fetchMock.mockResolvedValue(answer);
  const view = await show('first');
  await wait(SLOW_AFTER_MS * 2);
  expect(isSlow(view)).toBe(false);
});

test('два медленных запроса: гаснет после последнего', async () => {
  const first = deferred<Response>();
  const second = deferred<Response>();
  fetchMock.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  const view = await show('first', 'second');
  await wait(SLOW_AFTER_MS);
  expect(byText(view.container, SLOW)).toHaveLength(1);
  await act(async () => first.resolve(answer));
  await wait(0);
  expect(isSlow(view)).toBe(true);
  await act(async () => second.reject(new TypeError('сеть')));
  await wait(0);
  expect(isSlow(view)).toBe(false);
});

test('отмена запроса гасит признак, следующий запрос считается заново', async () => {
  fetchMock.mockReturnValue(new Promise(() => {}));
  const view = await show('first');
  await wait(SLOW_AFTER_MS);
  expect(isSlow(view)).toBe(true);
  await act(async () => view.client.cancelQueries());
  await wait(0);
  expect(isSlow(view)).toBe(false);
  await act(async () => void view.client.refetchQueries());
  await wait(SLOW_AFTER_MS - 1);
  expect(isSlow(view)).toBe(false);
  await act(async () => view.client.cancelQueries());
});

test('запрос идёт, но показывать его некому: сообщения нет', async () => {
  fetchMock.mockReturnValue(new Promise(() => {}));
  const view = await show();
  await act(async () => {
    void view.client.prefetchQuery({
      queryKey: ['first'],
      queryFn: ({ signal }) => request('GET', '/first', { signal }),
    });
  });
  await wait(SLOW_AFTER_MS);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(isSlow(view)).toBe(false);
  await act(async () => view.client.cancelQueries());
});

test('данные уже есть или медленный запрос чужой: сообщения нет', async () => {
  fetchMock.mockResolvedValueOnce(answer);
  const view = await show('first');
  fetchMock.mockReturnValue(new Promise(() => {}));
  await act(async () => void view.client.refetchQueries());
  await wait(SLOW_AFTER_MS);
  expect(isSlow(view)).toBe(false);
  await act(async () => view.client.cancelQueries());

  const other = await show('other');
  await wait(SLOW_AFTER_MS);
  expect(isSlow(other)).toBe(false);
  await act(async () => other.client.cancelQueries());
});
