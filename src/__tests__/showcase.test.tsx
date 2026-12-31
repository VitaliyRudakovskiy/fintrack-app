import { act, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { createRoot, type TestInstance } from 'test-renderer';

import { Showcase } from '@/components/dev/Showcase';
import { sections } from '@/components/ui/__demo__/sections';
import { FontsLoadedContext } from '@/theme/fonts';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { textStyle, textVariants } from '@/theme/typography';

let mockParams: { section?: string } = {};
const mockLink = jest.fn();
const mockRouter = {
  canGoBack: jest.fn(() => true),
  back: jest.fn(),
  replace: jest.fn(),
};

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => mockRouter,
  Link: ({ children, ...props }: { children: ReactNode }) => {
    mockLink(props);
    return children;
  },
}));

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

beforeEach(() => {
  mockParams = {};
  jest.clearAllMocks();
});

async function renderShowcase(section?: string) {
  mockParams = section === undefined ? {} : { section };
  const root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });
  await act(async () => {
    root.render(
      <ThemeProvider>
        <FontsLoadedContext value>
          <Showcase />
        </FontsLoadedContext>
      </ThemeProvider>,
    );
  });
  return root.container;
}

const withText = (container: TestInstance, text: string) =>
  container.queryAll((node) => node.children.includes(text));

const byTestId = (container: TestInstance, testID: string) =>
  container.queryAll((node) => node.props.testID === testID);

async function press(container: TestInstance, text: string) {
  let node: TestInstance | null = withText(container, text)[0];
  while (node && !node.props.onClick) {
    node = node.parent;
  }
  await act(async () => node?.props.onClick({ nativeEvent: {} }));
}

test('список показывает все разделы, первый AppText', async () => {
  const container = await renderShowcase();
  expect(sections[0].title).toBe('AppText');
  expect(withText(container, 'Компоненты')).toHaveLength(1);
  sections.forEach(({ id, title }) => {
    expect(withText(container, title)).toHaveLength(1);
    expect(mockLink).toHaveBeenCalledWith(
      expect.objectContaining({
        push: true,
        href: { pathname: '/dev/components', params: { section: id } },
      }),
    );
  });
});

test('адреса разделов не повторяются', () => {
  expect(new Set(sections.map(({ id }) => id)).size).toBe(sections.length);
});

test('раздел AppText показывает каждый стиль с именем и примером', async () => {
  const container = await renderShowcase('app-text');
  expect(byTestId(container, 'fintrack-demo-apptext')).toHaveLength(1);

  const samples = withText(container, 'Пример текста 1\u00A0284,50');
  expect(samples).toHaveLength(textVariants.length);
  textVariants.forEach((variant, index) => {
    expect(withText(container, variant)).toHaveLength(1);
    expect(StyleSheet.flatten(samples[index].props.style)).toMatchObject(textStyle(variant, true));
  });
});

test('неизвестный раздел показывает список', async () => {
  const container = await renderShowcase('unknown');
  expect(withText(container, 'Компоненты')).toHaveLength(1);
  expect(withText(container, 'Назад')).toHaveLength(0);
});

test('переключатель меняет цвета и отмечает выбранную тему', async () => {
  const container = await renderShowcase();
  const background = () =>
    StyleSheet.flatten(byTestId(container, 'fintrack-dev-showcase')[0].props.style).backgroundColor;
  const checked = () =>
    container
      .queryAll((node) => node.props.accessibilityState?.checked === true)
      .map((node) => withText(node, 'Тёмная').length > 0);

  expect(background()).toBe('#F0F3F1');
  expect(checked()).toEqual([false]);

  await press(container, 'Тёмная');
  expect(background()).toBe('#0E1412');
  expect(checked()).toEqual([true]);

  await press(container, 'Светлая');
  expect(background()).toBe('#F0F3F1');
});

test('«Назад» возвращает по истории, а после прямого перехода открывает список', async () => {
  const container = await renderShowcase('app-text');
  await press(container, 'Назад');
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  expect(mockRouter.replace).not.toHaveBeenCalled();

  mockRouter.canGoBack.mockReturnValueOnce(false);
  await press(container, 'Назад');
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  expect(mockRouter.replace).toHaveBeenCalledWith('/dev/components');
});
