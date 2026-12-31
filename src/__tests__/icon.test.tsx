import { useColorScheme } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { Icon, categoryIconNames } from '@/components/ui/Icon';
import { interfaceIcons } from '@/components/ui/icons/interface';
import { flatStyle, renderUI } from '@/test-utils/render';

const CATEGORY_NAMES = [
  'shopping-cart',
  'house-line',
  'coffee',
  'taxi',
  'first-aid-kit',
  'gift',
  'film-slate',
  'paw-print',
  'baby',
  't-shirt',
  'barbell',
  'airplane-tilt',
  'book-open',
  'device-mobile',
  'wrench',
  'gas-pump',
  'scissors',
  'game-controller',
  'briefcase',
  'laptop',
  'arrow-u-up-left',
  'dots-three-outline',
];

const deviceScheme = jest.mocked(useColorScheme);

afterEach(() => {
  deviceScheme.mockReturnValue('light');
});

// Библиотека сама ставит testID с именем и начертанием нарисованного значка.
const glyph = (container: TestInstance) =>
  container.queryAll((node) => String(node.props.testID).startsWith('phosphor-react-native-'))[0];

test('значки категорий совпадают с задачей', () => {
  expect(categoryIconNames).toEqual(CATEGORY_NAMES);
});

test.each([...CATEGORY_NAMES, ...Object.keys(interfaceIcons)])(
  '%s рисуется своим значком',
  async (name) => {
    const { container } = await renderUI(<Icon name={name} />);
    expect(glyph(container).props.testID).toBe(`phosphor-react-native-${name}-regular`);
  },
);

test.each([null, undefined, '', 'unknown', 'constructor'])(
  'имя %p заменяется на dots-three-outline',
  async (name) => {
    const { container } = await renderUI(<Icon name={name} />);
    expect(glyph(container).props.testID).toBe('phosphor-react-native-dots-three-outline-regular');
  },
);

test('по умолчанию размер 24 и цвет ink текущей темы', async () => {
  const { container, rerender } = await renderUI(<Icon name="house" />);
  expect(flatStyle(container.queryAll(() => true)[0])).toEqual({ width: 24, height: 24 });
  expect(glyph(container).props).toMatchObject({ width: 24, height: 24, color: '#14211D' });

  deviceScheme.mockReturnValue('dark');
  await rerender(<Icon name="house" />);
  expect(glyph(container).props.color).toBe('#ECF2EF');
});

test('size, filled, цвет из темы и hex доходят до значка', async () => {
  const { container, rerender } = await renderUI(
    <Icon name="house" size={40} color="danger" filled />,
  );
  expect(flatStyle(container.queryAll(() => true)[0])).toEqual({ width: 40, height: 40 });
  expect(glyph(container).props).toMatchObject({
    testID: 'phosphor-react-native-house-fill',
    width: 40,
    height: 40,
    color: '#AE3225',
  });

  await rerender(<Icon name="house" color="#8A3B5C" />);
  expect(glyph(container).props.color).toBe('#8A3B5C');
});

test('weight bold меняет начертание', async () => {
  const { container } = await renderUI(<Icon name="plus" weight="bold" />);
  expect(glyph(container).props.testID).toBe('phosphor-react-native-plus-bold');
});

test('значок скрыт от программ озвучивания', async () => {
  const { container } = await renderUI(<Icon name="house" />);
  expect(container.queryAll(() => true)[0].props).toMatchObject({
    accessibilityElementsHidden: true,
    importantForAccessibility: 'no-hide-descendants',
  });
});

test('значок скрыт от озвучивания: в вебе для этого нужен именно aria-hidden', async () => {
  const { container } = await renderUI(<Icon name="house" />);
  expect(container.queryAll(() => true)[0].props['aria-hidden']).toBe(true);
});

test('из корня phosphor-react-native берутся только типы', () => {
  // Типов Node в проекте нет, поэтому нужные функции описаны здесь.
  const { readdirSync, readFileSync } = jest.requireActual<{
    readdirSync: (path: string, options: { recursive: true }) => string[];
    readFileSync: (path: string, encoding: 'utf8') => string;
  }>('node:fs');

  const offenders = readdirSync('src', { recursive: true })
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => /\.tsx?$/.test(file) && !file.includes('__tests__'))
    .filter((file) => {
      const source = readFileSync(`src/${file}`, 'utf8');
      const statements =
        source.match(/^(?:import|export)\b[^;]*?['"]phosphor-react-native['"]/gm) ?? [];
      const dynamic = /(?:require|import)\(\s*['"]phosphor-react-native['"]/.test(source);
      return dynamic || statements.some((statement) => !/^(?:import|export) type\b/.test(statement));
    });
  expect(offenders).toEqual([]);
});
