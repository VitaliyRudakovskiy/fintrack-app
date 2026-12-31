import { act } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import { createRoot } from 'test-renderer';

import StartScreen from '@/app/index';
import { ThemeProvider } from '@/theme/ThemeProvider';

const deviceScheme = jest.mocked(useColorScheme);

afterEach(() => {
  deviceScheme.mockReturnValue('light');
});

async function renderScreen() {
  const root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });

  await act(async () => {
    root.render(
      <ThemeProvider>
        <StartScreen />
      </ThemeProvider>,
    );
  });

  return root.container;
}

test('стартовый экран показывает название приложения', async () => {
  const container = await renderScreen();

  const texts = container.queryAll((node) => node.children.includes('FinTrack'));
  expect(texts).toHaveLength(1);
});

test.each([
  ['light', '#F0F3F1', '#14211D'],
  ['dark', '#0E1412', '#ECF2EF'],
] as const)('в схеме %s фон %s и текст %s', async (scheme, background, ink) => {
  deviceScheme.mockReturnValue(scheme);
  const container = await renderScreen();

  const [text] = container.queryAll((node) => node.children.includes('FinTrack'));
  expect(StyleSheet.flatten(text.props.style)).toMatchObject({
    color: ink,
    fontSize: 30,
    lineHeight: 36,
  });
  expect(StyleSheet.flatten(text.parent?.props.style)).toMatchObject({
    backgroundColor: background,
  });
});
