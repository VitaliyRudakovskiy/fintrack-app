import { act } from 'react';
import { createRoot } from 'test-renderer';

import { STORAGE_KEYS } from '@/lib/storageKeys';
import { palettes } from '@/theme/colors';
import { useDocumentTheme } from '@/theme/documentTheme.web';
import type { ThemeMode } from '@/theme/ThemeProvider';

const { readFileSync } = jest.requireActual<{
  readFileSync: (path: string, encoding: 'utf8') => string;
}>('node:fs');
const html = readFileSync('public/index.html', 'utf8');
const style = /<style id="theme">([\s\S]*?)<\/style>/.exec(html)![1];
const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1];

const colors = (scheme: 'light' | 'dark') => ({
  background: palettes[scheme].bg,
  'color-scheme': scheme,
});
/** Правила по порядку: [селектор, фон и color-scheme]. */
const rules = [...style.matchAll(/(html[^\s{]*)\s*\{([^{}]*)\}/g)].map(([, selector, body]) => [
  selector,
  {
    background: /background-color: (#\w+)/.exec(body)?.[1],
    'color-scheme': /color-scheme: (\w+)/.exec(body)?.[1],
  },
]);

test('фон до загрузки равен фону приложения, выбор человека стоит после темы системы', () => {
  expect(rules).toEqual([
    ['html', colors('light')],
    ['html', colors('dark')],
    ["html[data-theme='light']", colors('light')],
    ["html[data-theme='dark']", colors('dark')],
  ]);
  const media = style.indexOf('@media (prefers-color-scheme: dark)');
  expect(media).toBeGreaterThan(style.indexOf('html {'));
  expect(media).toBeLessThan(style.indexOf('html[data-theme'));
});

test('скрипт не ждёт загрузки и стоит до тела страницы', () => {
  expect(html.indexOf('<script>')).toBeLessThan(html.indexOf('</head>'));
});

describe('data-theme', () => {
  const globals = globalThis as { document?: unknown };
  const original = globals.document;
  const dataset: { theme?: string } = {};
  beforeEach(() => {
    delete dataset.theme;
    globals.document = { documentElement: { dataset } };
  });
  afterEach(() => {
    globals.document = original;
  });

  const runScript = (localStorage: unknown) =>
    new Function('localStorage', 'document', script)(localStorage, globals.document);

  test.each([
    ['light', 'light'],
    ['dark', 'dark'],
    ['system', undefined],
    ['розовая', undefined],
    [null, undefined],
  ])('до загрузки: в хранилище %s', (value, expected) => {
    const getItem = jest.fn(() => value);
    runScript({ getItem });
    expect(getItem.mock.calls).toEqual([[STORAGE_KEYS.theme]]);
    expect(dataset.theme).toBe(expected);
  });

  test('до загрузки: хранилище запрещено', () => {
    const denied = {
      getItem: () => {
        throw new Error('SecurityError');
      },
    };
    expect(() => runScript(denied)).not.toThrow();
    expect(dataset.theme).toBeUndefined();
  });

  test('после загрузки: непрочитанный выбор не трогает, дальше следует за режимом', async () => {
    function Page({ mode, loaded }: { mode: ThemeMode; loaded: boolean }) {
      useDocumentTheme(mode, loaded);
      return null;
    }
    dataset.theme = 'dark';
    const root = createRoot();
    const seen = [];
    for (const [mode, loaded] of [
      ['system', false],
      ['dark', true],
      ['light', true],
      ['system', true],
    ] as const) {
      await act(async () => root.render(<Page mode={mode} loaded={loaded} />));
      seen.push(dataset.theme);
    }
    expect(seen).toEqual(['dark', 'dark', 'light', undefined]);
  });
});
