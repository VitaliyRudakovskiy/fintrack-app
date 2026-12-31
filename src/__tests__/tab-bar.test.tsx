import { act, type ComponentProps } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TestInstance } from 'test-renderer';

import { TAB_BAR_HEIGHT, TabBar, type TabKey } from '@/components/ui/TabBar';
import {
  byRole,
  byText,
  flatStyle,
  press,
  pressIn,
  pressOut,
  renderUI,
} from '@/test-utils/render';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: jest.fn(() => ({ top: 0, right: 0, bottom: 0, left: 0 })),
}));
jest.mock('@/lib/spaceKey', () => jest.requireActual('@/lib/spaceKey.web'));

const onSelect = jest.fn();
const onAdd = jest.fn();

beforeEach(() => {
  onSelect.mockClear();
  onAdd.mockClear();
});

const bar = (props: Partial<ComponentProps<typeof TabBar>> = {}) => (
  <TabBar active="home" onSelect={onSelect} onAdd={onAdd} {...props} />
);

const LABELS = ['Главная', 'Операции', 'Накопления', 'Отчёт'];
const KEYS: TabKey[] = ['home', 'ops', 'save', 'report'];
const GLYPHS = ['house', 'list-bullets', 'coins', 'chart-bar'];

const byId = (container: TestInstance, testID: string) =>
  container.queryAll((node) => node.props.testID === testID);
const tabs = (container: TestInstance) => byRole(container, 'tab');
const add = (container: TestInstance) => byRole(container, 'button')[0];
const nameOf = (node: TestInstance) => node.props.accessibilityLabel ?? node.props['aria-label'];

test('порядок пунктов, «+» посередине', async () => {
  const { container } = await renderUI(bar());
  expect(byRole(container, 'tablist')).toHaveLength(1);
  const names = container
    .queryAll((node) => 'onClick' in node.props)
    .map((node) => nameOf(node));
  expect(names).toEqual(['Главная', 'Операции', 'Записать операцию', 'Накопления', 'Отчёт']);
});

test('каждый пункт отдаёт свой ключ, активный тоже; «+» вызывает только onAdd', async () => {
  const { container } = await renderUI(bar());
  for (const tab of tabs(container)) await press(tab);
  expect(onSelect.mock.calls).toEqual(KEYS.map((key) => [key]));
  expect(onAdd).not.toHaveBeenCalled();
  await press(add(container));
  expect(onAdd).toHaveBeenCalledTimes(1);
  expect(onSelect).toHaveBeenCalledTimes(4);
});

test('пробел тоже выбирает пункт', async () => {
  const { container } = await renderUI(bar());
  const space = { key: ' ', repeat: false, preventDefault: () => {} };
  await act(async () => tabs(container)[2].props.onKeyDown(space));
  expect(onSelect.mock.calls).toEqual([['save']]);
});

test.each(KEYS.map((key, index) => [key, index] as const))(
  'активен %s: значок, цвет, начертание и признак только у него',
  async (key, active) => {
    const { container } = await renderUI(bar({ active: key }));
    tabs(container).forEach((tab, index) => {
      const selected = index === active;
      expect(tab.props.accessibilityState?.selected).toBe(selected);
      expect(byId(tab, `phosphor-react-native-${GLYPHS[index]}-fill`)).toHaveLength(
        selected ? 1 : 0,
      );
      expect(byId(tab, `phosphor-react-native-${GLYPHS[index]}-regular`)).toHaveLength(
        selected ? 0 : 1,
      );
      const [label] = byText(tab, LABELS[index]);
      expect(flatStyle(label)).toMatchObject({
        fontSize: 11,
        color: selected ? '#1B4D3E' : '#5A6862',
        fontFamily: selected ? 'GolosText_600SemiBold' : 'GolosText_500Medium',
      });
      expect(label.props).toMatchObject({ maxFontSizeMultiplier: 1, numberOfLines: 1 });
    });
  },
);

test('«+» из макета', async () => {
  const { container } = await renderUI(bar());
  expect(flatStyle(add(container))).toMatchObject({
    width: 58,
    height: 46,
    borderRadius: 16,
    backgroundColor: '#1B4D3E',
  });
  expect(byId(container, 'phosphor-react-native-plus-bold')[0].props).toMatchObject({
    width: 24,
    color: '#FFFFFF',
  });
});

test.each([34, 0])('под меню отступ по вырезу %d, высота без него 60', async (bottom) => {
  jest.mocked(useSafeAreaInsets).mockReturnValueOnce({ top: 0, right: 0, bottom, left: 0 });
  const { container } = await renderUI(bar());
  const { paddingBottom, paddingTop, borderTopWidth } = flatStyle(byId(container, 'tab-bar')[0]);
  expect(paddingBottom).toBe(bottom);
  expect(paddingTop + borderTopWidth + flatStyle(tabs(container)[0]).height).toBe(60);
  expect(TAB_BAR_HEIGHT).toBe(60);
});

describe('долгое нажатие', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });
  const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
  const preview = (container: TestInstance) => byId(container, 'tab-preview')[0];

  test('показывает подпись крупно, пока палец не отпущен, и пункт не выбирает', async () => {
    const { container } = await renderUI(bar());
    const tab = tabs(container)[2];
    await pressIn(tab);
    expect(preview(container)).toBeUndefined();
    await wait(600);
    const [label] = byText(preview(container), 'Накопления');
    expect(flatStyle(label)).toMatchObject({ fontSize: 24, color: '#FFFFFF' });
    // Эта подпись, в отличие от меню, растёт вместе со шрифтом.
    expect(label.props.maxFontSizeMultiplier).toBeUndefined();
    expect(flatStyle(preview(container)).pointerEvents).toBe('none');
    expect(preview(container).props['aria-hidden']).toBe(true);

    await pressOut(tab);
    await wait(600);
    expect(preview(container)).toBeUndefined();
    expect(onSelect).not.toHaveBeenCalled();
  });

  test('короткое ничего не показывает', async () => {
    const { container } = await renderUI(bar());
    await pressIn(tabs(container)[1]);
    await wait(200);
    await pressOut(tabs(container)[1]);
    await wait(1000);
    expect(preview(container)).toBeUndefined();
  });

  test('у «+» крупной подписи нет', async () => {
    const { container } = await renderUI(bar());
    await pressIn(add(container));
    await wait(1000);
    expect(preview(container)).toBeUndefined();
  });
});
