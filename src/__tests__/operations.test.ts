import type { Transaction } from '@/api/transactions';
import {
  groupByDay,
  mergePages,
  nextPageParam,
  operationSubtitle,
  PAGE_SIZE,
} from '@/lib/operations';

let nextId = 1;
const operation = (date: string, fields: Partial<Transaction> = {}) =>
  ({
    id: nextId++,
    date,
    amount_cents: 100,
    type: 'expense',
    source: 'manual',
    note: '',
    ...fields,
  }) as Transaction;
const many = (count: number, date: string) => Array.from({ length: count }, () => operation(date));
const ids = (items: readonly Transaction[]) => items.map(({ id }) => id);

beforeEach(() => {
  nextId = 1;
});

describe('groupByDay', () => {
  test('дни по порядку; доходы плюсом, расходы и траты из копилки минусом', () => {
    const items = [
      operation('2026-12-30', { amount_cents: 210000, type: 'income' }),
      operation('2026-12-30', { amount_cents: 4270 }),
      operation('2026-12-30', { amount_cents: 15000, source: 'savings_spend' }),
      operation('2026-12-29', { amount_cents: 12425 }),
    ];
    expect(groupByDay(items, false)).toEqual([
      { date: '2026-12-30', totalCents: 190730, items: items.slice(0, 3) },
      { date: '2026-12-29', totalCents: -12425, items: items.slice(3) },
    ]);
  });

  test('у последнего дня нет итога, пока он загружен не целиком', () => {
    const items = [...many(2, '2026-12-30'), ...many(150, '2026-12-29')];
    expect(groupByDay(items.slice(0, 100), true).map((day) => day.totalCents)).toEqual([
      -200,
      null,
    ]);
    expect(groupByDay(items, false).map((day) => day.totalCents)).toEqual([-200, -15000]);
  });

  test('пусто', () => {
    expect(groupByDay([], false)).toEqual([]);
  });
});

test.each([
  ['Евроопт', 'manual', 'Евроопт'],
  ['  ', 'manual', undefined],
  ['Подарок маме', 'savings_spend', 'Подарок маме, из копилки'],
  ['', 'savings_spend', 'Из копилки'],
] as const)('подпись «%s», %s: %s', (note, source, subtitle) => {
  expect(operationSubtitle(note, source)).toBe(subtitle);
});

describe('страницы', () => {
  const PERIOD = { from: '2026-12-01', to: '2026-12-31' };
  let server: Transaction[];

  const compare = (a: Transaction, b: Transaction) => b.date.localeCompare(a.date) || b.id - a.id;

  /** Отвечает, как GET /transactions. */
  function load(pages: Transaction[][]): Transaction[] {
    const param = pages.length ? nextPageParam(pages) : null;
    if (param === undefined) throw new Error('Страниц больше нет');
    const to = param?.to ?? PERIOD.to;
    const page = server
      .filter(({ date }) => date >= PERIOD.from && date <= to)
      .sort(compare)
      .slice(param?.offset ?? 0)
      .slice(0, PAGE_SIZE);
    if (param && !page.some(({ id }) => id === param.anchorId)) throw new Error('Нет опоры');
    return page;
  }

  function loadAll(between: () => void) {
    const pages = [load([])];
    between();
    while (nextPageParam(pages) !== undefined) pages.push(load(pages));
    return pages;
  }

  // Граница первой страницы: 40 операций за 30 декабря и 60 из 150 за 29-е.
  beforeEach(() => {
    server = [...many(130, '2026-12-28'), ...many(150, '2026-12-29'), ...many(40, '2026-12-30')];
  });

  const remove = (count: number) => {
    // Сверху граничного дня: сдвигается всё, что ниже.
    const doomed = new Set(
      server
        .filter(({ date }) => date === '2026-12-29')
        .sort(compare)
        .slice(0, count),
    );
    server = server.filter((item) => !doomed.has(item));
  };

  test.each([
    ['ничего не менялось', () => {}],
    ['новая сегодня', () => void server.push(operation('2026-12-31'))],
    ['новые задним числом в граничный день', () => void server.push(...many(12, '2026-12-29'))],
    ['одна удалена в граничном дне', () => remove(1)],
    ['десять минус одна удалены в граничном дне', () => remove(9)],
    [
      'удалены и добавлены сразу',
      () => {
        remove(5);
        server.push(...many(3, '2026-12-29'), operation('2026-12-30'));
      },
    ],
  ])('%s: ни повторов, ни пропусков', (_name, change) => {
    const before = [...server];
    const items = mergePages(loadAll(change));
    expect(new Set(ids(items)).size).toBe(items.length);
    const kept = before.filter((item) => server.includes(item));
    expect(ids(items)).toEqual(expect.arrayContaining(ids(kept)));
    expect(items).toEqual([...items].sort(compare));
  });

  test.each([
    ['удалено больше десяти', () => remove(11)],
    [
      'удалена сама последняя строка',
      () => {
        const last = load([]).at(-1);
        server = server.filter((item) => item !== last);
      },
    ],
  ])('%s: пропуск замечен, а не скрыт', (_name, change) => {
    expect(() => loadAll(change)).toThrow('Нет опоры');
  });

  test('после повторного чтения первых страниц подгрузка продолжается', () => {
    load([]);
    remove(20);
    const items = mergePages(loadAll(() => {}));
    expect(ids(items).sort()).toEqual(ids(server).sort());
  });

  test('повторно пришедшая операция берётся из свежего ответа', () => {
    const [old] = many(1, '2026-12-29');
    expect(mergePages([[old], [{ ...old, note: 'новая' }]])).toEqual([{ ...old, note: 'новая' }]);
  });

  test('короткая страница последняя, ровно сто ещё нет', () => {
    expect(nextPageParam([many(99, '2026-12-29')])).toBeUndefined();
    expect(nextPageParam([[]])).toBeUndefined();
    const page = many(100, '2026-12-29').reverse();
    expect(nextPageParam([page])).toEqual({ to: '2026-12-29', offset: 90, anchorId: page[99].id });
    const mixed = [...many(97, '2026-12-29'), ...many(3, '2026-12-28')];
    expect(nextPageParam([mixed])).toMatchObject({ to: '2026-12-28', offset: 0 });
  });
});
