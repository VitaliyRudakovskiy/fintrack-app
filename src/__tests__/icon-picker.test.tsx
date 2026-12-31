import type { ComponentProps } from 'react';
import { useColorScheme } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { categoryIconNames } from '@/components/ui/Icon';
import { iconNameRu } from '@/components/ui/iconNames.ru';
import { IconPicker } from '@/components/ui/IconPicker';
import { byRole, flatStyle, press, renderUI } from '@/test-utils/render';

const deviceScheme = jest.mocked(useColorScheme);
const onChange = jest.fn();

beforeEach(() => {
  onChange.mockClear();
});

afterEach(() => {
  deviceScheme.mockReturnValue('light');
});

const ICONS = ['shopping-cart', 'coffee', 'paw-print'];

const picker = (props: Partial<ComponentProps<typeof IconPicker>> = {}) => (
  <IconPicker icons={ICONS} value="paw-print" color="#A3541F" onChange={onChange} {...props} />
);

const cells = (container: TestInstance) =>
  byRole(container, 'button').map((node) => {
    const [glyph] = node.queryAll((item) =>
      String(item.props.testID).startsWith('phosphor-react-native-'),
    );
    return {
      name: node.props.accessibilityLabel,
      selected: node.props.accessibilityState.selected,
      background: flatStyle(node).backgroundColor,
      glyph: glyph.props.testID.replace('phosphor-react-native-', ''),
      color: glyph.props.color,
    };
  });

test('у каждого значка категории своё русское название', () => {
  const names = categoryIconNames.map(iconNameRu);
  names.forEach((name) => expect(name).toMatch(/^[А-ЯЁ][а-яё]+$/));
  expect(new Set(names).size).toBe(22);
  expect(['shopping-cart', 'taxi', 'dots-three-outline'].map(iconNameRu)).toEqual([
    'Корзина',
    'Такси',
    'Другое',
  ]);
  expect(['unknown', 'constructor'].map(iconNameRu)).toEqual(['Другой значок', 'Другой значок']);
});

test.each([
  ['light', '#A3541F', '#FFFFFF', '#E7ECE9', '#4F5E58'],
  ['dark', '#EBA06C', '#18201D', '#25302B', '#A9B7B0'],
] as const)('цвета в схеме %s', async (scheme, tint, surface, plate, ink) => {
  deviceScheme.mockReturnValue(scheme);
  const { container } = await renderUI(picker());
  const other = { selected: false, background: plate, color: ink };
  expect(cells(container)).toEqual([
    { name: 'Корзина', glyph: 'shopping-cart-regular', ...other },
    { name: 'Кофе', glyph: 'coffee-regular', ...other },
    {
      name: 'Лапа',
      glyph: 'paw-print-regular',
      selected: true,
      background: tint,
      color: surface,
    },
  ]);
});

test('без цвета выбранный серый', async () => {
  const { container } = await renderUI(picker({ color: null }));
  expect(cells(container)[2].background).toBe('#4F5E58');
});

test.each([
  ['вне списка', 'briefcase', ['Портфель', 'Корзина', 'Кофе', 'Лапа'], ['Портфель']],
  ['незнакомый', 'rocket', ['Другой значок', 'Корзина', 'Кофе', 'Лапа'], ['Другой значок']],
  ['из списка', 'coffee', ['Корзина', 'Кофе', 'Лапа'], ['Кофе']],
  ['null', null, ['Корзина', 'Кофе', 'Лапа'], []],
])('текущий %s', async (_name, value, names, selected) => {
  const { container } = await renderUI(picker({ value }));
  const all = cells(container);
  expect(all.map((cell) => cell.name)).toEqual(names);
  expect(all.filter((cell) => cell.selected).map((cell) => cell.name)).toEqual(selected);
});

test('нажатие отдаёт имя значка', async () => {
  const { container } = await renderUI(picker());
  await press(byRole(container, 'button')[1]);
  expect(onChange.mock.calls).toEqual([['coffee']]);
});

test('шесть в ряд, высота 48', async () => {
  const { container } = await renderUI(picker());
  const [button] = byRole(container, 'button');
  expect(flatStyle(button)).toMatchObject({ height: 48, borderRadius: 14 });
  const width = parseFloat(flatStyle(button.parent!).width);
  expect(Math.floor(100 / width)).toBe(6);
});
