import type { Deposit } from '@/api/deposits';
import { mergeDepositPages, nextDepositPage, PAGE_SIZE } from '@/components/deposit/depositPages';

const deposit = (id: number) => ({ id, amount_cents: 100, note: '', author_id: 1 }) as Deposit;
/** Свежие первыми, как на сервере. */
const many = (count: number, first = count) =>
  Array.from({ length: count }, (_, index) => deposit(first - index));
const ids = (items: readonly Deposit[]) => items.map(({ id }) => id);

test('конец: пусто или неполная страница', () => {
  expect(nextDepositPage([])).toBeUndefined();
  expect(nextDepositPage([[]])).toBeUndefined();
  expect(nextDepositPage([many(PAGE_SIZE - 1)])).toBeUndefined();
  expect(nextDepositPage([many(PAGE_SIZE, 150), many(60)])).toBeUndefined();
});

test('следующая страница с перекрытием', () => {
  expect(nextDepositPage([many(100, 300)])).toEqual({ offset: 90, anchorId: 201 });
  expect(nextDepositPage([many(100, 300), many(100, 210)])).toEqual({ offset: 180, anchorId: 111 });
});

test('повторы убраны, порядок API, значение из поздней страницы', () => {
  const fresh = { ...deposit(2), note: 'новая' };
  const merged = mergeDepositPages([
    [deposit(3), deposit(2)],
    [fresh, deposit(1)],
  ]);
  expect(ids(merged)).toEqual([3, 2, 1]);
  expect(merged[1].note).toBe('новая');
});

describe('список меняется между страницами', () => {
  /** Как useDepositPages: без последней строки в ответе страницы читаются заново. */
  function readAll(server: Deposit[], change: (step: number) => void) {
    const page = (offset: number) => server.slice(offset, offset + PAGE_SIZE);
    let pages = [page(0)];
    let restarts = 0;
    for (let step = 0; step < 10; step++) {
      const next = nextDepositPage(pages);
      if (!next) return { items: mergeDepositPages(pages), restarts };
      change(step);
      const loaded = page(next.offset);
      if (loaded.some(({ id }) => id === next.anchorId)) pages.push(loaded);
      else {
        restarts++;
        pages = [page(0)];
      }
    }
    throw new Error('Загрузка не закончилась');
  }

  test.each([
    ['добавлено 25', (server: Deposit[]) => server.unshift(...many(25, 1025)), 0],
    ['отменено 9 загруженных', (server: Deposit[]) => server.splice(20, 9), 0],
    ['отменена последняя загруженная', (server: Deposit[]) => server.splice(99, 1), 1],
    ['отменено 11 загруженных', (server: Deposit[]) => server.splice(20, 11), 1],
    [
      'добавлено 5, отменено 12',
      (server: Deposit[]) => {
        server.splice(30, 12);
        server.unshift(...many(5, 1005));
      },
      0,
    ],
  ])('%s: все прежние пополнения есть и не повторяются', (_name, edit, restarts) => {
    const server = many(250);
    const before = new Set(ids(server));
    const read = readAll(server, (step) => step === 0 && edit(server));
    const got = ids(read.items);
    expect(read.restarts).toBe(restarts);
    expect(new Set(got).size).toBe(got.length);
    expect(got).toEqual(expect.arrayContaining(ids(server).filter((id) => before.has(id))));
    expect(got).toEqual([...got].sort((left, right) => right - left));
  });
});
