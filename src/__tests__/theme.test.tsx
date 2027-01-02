import { act } from 'react';
import { useColorScheme } from 'react-native';
import { createRoot } from 'test-renderer';

import { categoryColor } from '@/theme/category-color';
import { palettes } from '@/theme/colors';
import { radius, spacing } from '@/theme/layout';
import { useDocumentTheme } from '@/theme/documentTheme';
import { ThemeProvider, useTheme, type ThemeMode } from '@/theme/ThemeProvider';
import { getItem, setItem } from '@/lib/storage';
import type { ReadResult } from '@/lib/storageKeys';

jest.mock('@/lib/storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
jest.mock('@/theme/documentTheme', () => ({ useDocumentTheme: jest.fn() }));

// Значения выписаны из макета отдельно, чтобы опечатка в colors.ts роняла тест.
const DESIGN: Record<string, [light: string, dark: string]> = {
  bg: ['#F0F3F1', '#0E1412'],
  surface: ['#FFFFFF', '#18201D'],
  'surface-2': ['#E7ECE9', '#25302B'],
  ink: ['#14211D', '#ECF2EF'],
  'ink-2': ['#4F5E58', '#A9B7B0'],
  'ink-3': ['#5A6862', '#8D9C95'],
  line: ['#D8DFDB', '#2D3934'],
  primary: ['#1B4D3E', '#8CD1B2'],
  'on-primary': ['#FFFFFF', '#0A2A1F'],
  'primary-soft': ['#D6E6DE', '#21382F'],
  personal: ['#1B4D3E', '#1E4A3C'],
  'on-personal': ['#FFFFFF', '#ECF6F1'],
  'on-personal-2': ['#BCD6CB', '#A9C8BB'],
  savings: ['#F2C14E', '#D9A83A'],
  'on-savings': ['#2E2205', '#2A1E02'],
  'on-savings-2': ['#5E470D', '#4D3806'],
  goal: ['#BBD3E8', '#2C4C66'],
  'on-goal': ['#11293E', '#E6F0F9'],
  'on-goal-2': ['#36536C', '#AFC8DD'],
  income: ['#1B7446', '#74D3A0'],
  danger: ['#AE3225', '#F2938A'],
  'on-danger': ['#FFFFFF', '#3A0F0A'],
  'danger-soft': ['#F8E1DD', '#42231F'],
  scrim: ['#0E1412B3', '#000000B8'],
  snack: ['#14211D', '#ECF2EF'],
  'on-snack': ['#FFFFFF', '#14211D'],
  'snack-action': ['#8CD1B2', '#1B4D3E'],
  'cat-food': ['#26704A', '#77C79C'],
  'cat-home': ['#6B5442', '#CDB29C'],
  'cat-cafe': ['#A3541F', '#EBA06C'],
  'cat-move': ['#2B6590', '#84BBE2'],
  'cat-health': ['#AD3A4C', '#EE93A1'],
  'cat-gift': ['#7A4A7E', '#CF9FD3'],
  'cat-fun': ['#7A5D00', '#E3BF55'],
  'cat-other': ['#4F5E58', '#A9B7B0'],
  'goal-tint': ['#11293E1A', '#E6F0F91F'],
  'goal-line': ['#11293E26', '#E6F0F926'],
  'savings-tint': ['#2E220521', '#2A1E022B'],
  'personal-tint': ['#FFFFFF24', '#FFFFFF1C'],
  'field-line': ['#7C8983', '#70807A'],
};

const CATEGORIES = Object.keys(DESIGN).filter((name) => name.startsWith('cat-'));

const deviceScheme = jest.mocked(useColorScheme);
const read = jest.mocked(getItem);
const write = jest.mocked(setItem);

beforeEach(() => {
  read.mockReset().mockResolvedValue({ ok: true, value: null });
  write.mockReset().mockResolvedValue(true);
});

afterEach(() => {
  deviceScheme.mockReturnValue('light');
});

describe('цвета', () => {
  test('светлая и тёмная палитры совпадают с макетом', () => {
    const names = Object.keys(DESIGN);
    expect(names).toHaveLength(40);
    expect(palettes.light).toEqual(
      Object.fromEntries(names.map((name) => [name, DESIGN[name][0]])),
    );
    expect(palettes.dark).toEqual(Object.fromEntries(names.map((name) => [name, DESIGN[name][1]])));
  });

  test('в обеих темах одинаковый набор имён', () => {
    expect(Object.keys(palettes.dark).sort()).toEqual(Object.keys(palettes.light).sort());
  });
});

test('отступы и скругления совпадают с макетом', () => {
  expect(spacing).toEqual({
    'space-4': 4,
    'space-8': 8,
    'space-12': 12,
    'space-16': 16,
    'space-20': 20,
    'space-24': 24,
    'space-32': 32,
  });
  expect(radius).toEqual({ 'r-control': 14, 'r-button': 16, 'r-tile': 18, 'r-sheet': 28 });
});

describe('цвет категории', () => {
  test('в макете восемь категорий', () => {
    expect(CATEGORIES).toHaveLength(8);
  });

  test.each([...CATEGORIES, 'income'] as const)('%s получает пару для текущей темы', (name) => {
    const [light, dark] = DESIGN[name];
    expect(categoryColor(light, 'dark')).toBe(dark);
    expect(categoryColor(light.toLowerCase(), 'dark')).toBe(dark);
    expect(categoryColor(light, 'light')).toBe(light);
    expect(categoryColor(light.toLowerCase(), 'light')).toBe(light);
  });

  test.each(['#B8862B', '#b8862b'])('незнакомый %s возвращается как есть', (hex) => {
    expect(categoryColor(hex, 'dark')).toBe(hex);
    expect(categoryColor(hex, 'light')).toBe(hex);
  });

  test('строка не в виде hex заменяется цветом «другое»', () => {
    expect(categoryColor('red', 'dark')).toBe('#A9B7B0');
  });

  test('цвета вне cat-* не подменяются', () => {
    expect(categoryColor('#14211D', 'dark')).toBe('#14211D');
  });
});

describe('ThemeProvider', () => {
  let theme: ReturnType<typeof useTheme>;

  function Probe() {
    theme = useTheme();
    return null;
  }

  async function renderTheme() {
    const root = createRoot();
    const render = () =>
      act(async () => {
        root.render(
          <ThemeProvider>
            <Probe />
          </ThemeProvider>,
        );
      });
    await render();
    return render;
  }

  test('по умолчанию следует схеме устройства и её смене', async () => {
    deviceScheme.mockReturnValue('light');
    const rerender = await renderTheme();
    expect(theme).toMatchObject({ mode: 'system', scheme: 'light', colors: palettes.light });

    deviceScheme.mockReturnValue('dark');
    await rerender();
    expect(theme).toMatchObject({ mode: 'system', scheme: 'dark', colors: palettes.dark });

    deviceScheme.mockReturnValue('light');
    await rerender();
    expect(theme).toMatchObject({ mode: 'system', scheme: 'light', colors: palettes.light });
  });

  test.each([
    ['light', 'dark'],
    ['dark', 'light'],
  ] as const)('режим %s не зависит от схемы устройства', async (mode, device) => {
    deviceScheme.mockReturnValue(device);
    await renderTheme();
    expect(theme.scheme).toBe(device);

    await act(async () => theme.setMode(mode));
    expect(theme).toMatchObject({ mode, scheme: mode, colors: palettes[mode] });

    await act(async () => theme.setMode('system'));
    expect(theme).toMatchObject({ mode: 'system', scheme: device });
  });

  test('страница в вебе узнаёт режим, когда он прочитан, и каждый новый выбор', async () => {
    const page = jest.mocked(useDocumentTheme);
    page.mockClear();
    read.mockResolvedValue({ ok: true, value: 'dark' });
    await renderTheme();
    expect(page.mock.calls[0]).toEqual(['system', false]);
    expect(page.mock.lastCall).toEqual(['dark', true]);
    await act(async () => theme.setMode('light'));
    expect(page.mock.lastCall).toEqual(['light', true]);
  });

  test('без схемы устройства тема светлая', async () => {
    deviceScheme.mockReturnValue(null);
    await renderTheme();
    expect(theme).toMatchObject({ scheme: 'light', colors: palettes.light });
  });

  test.each<[ReadResult, ThemeMode, 'light' | 'dark']>([
    [{ ok: true, value: 'light' }, 'light', 'light'],
    [{ ok: true, value: 'dark' }, 'dark', 'dark'],
    [{ ok: true, value: 'system' }, 'system', 'dark'],
    [{ ok: true, value: null }, 'system', 'dark'],
    [{ ok: true, value: 'розовая' }, 'system', 'dark'],
    [{ ok: false }, 'system', 'dark'],
  ])('в хранилище %j: режим %s', async (stored, mode, scheme) => {
    deviceScheme.mockReturnValue('dark');
    let answer!: (result: ReadResult) => void;
    read.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await renderTheme();
    expect(theme.loaded).toBe(false);
    await act(async () => answer(stored));
    expect(theme).toMatchObject({ loaded: true, mode, scheme });
    expect(read.mock.calls).toEqual([['fintrack.theme']]);
    expect(write).not.toHaveBeenCalled();
  });

  test('выбор виден сразу, записи идут по очереди, последняя побеждает', async () => {
    const finish: (() => void)[] = [];
    write.mockImplementation(() => new Promise((done) => finish.push(() => done(true))));
    await renderTheme();
    await act(async () => theme.setMode('dark'));
    await act(async () => theme.setMode('light'));
    expect(theme).toMatchObject({ mode: 'light', scheme: 'light' });
    expect(write.mock.calls).toEqual([['fintrack.theme', 'dark']]);
    await act(async () => finish[0]());
    expect(write.mock.lastCall).toEqual(['fintrack.theme', 'light']);
    await act(async () => finish[1]());
  });

  test('выбор не сохранился: тема всё равно действует', async () => {
    write.mockResolvedValue(false);
    await renderTheme();
    await act(async () => theme.setMode('dark'));
    expect(theme.scheme).toBe('dark');
  });

  test('useTheme вне провайдера бросает ошибку', async () => {
    const root = createRoot();
    // act возвращает thenable, а не Promise, поэтому для rejects нужна обёртка.
    const render = async () => {
      await act(async () => root.render(<Probe />));
    };
    await expect(render()).rejects.toThrow('useTheme вызван вне ThemeProvider');
  });
});
