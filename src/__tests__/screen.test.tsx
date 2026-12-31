import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { act, type ComponentProps } from 'react';
import { FlatList, Keyboard, RefreshControl, StyleSheet, Text, TextInput } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { RefreshScrollView } from '@/components/ui/RefreshScrollView';
import { Screen } from '@/components/ui/Screen';
import { TopBarStyle } from '@/components/ui/TopBarStyle';
import { TopBarStyle as WebTopBarStyle } from '@/components/ui/TopBarStyle.web';
import { palettes } from '@/theme/colors';
import { byText, flatStyle, renderUI } from '@/test-utils/render';

jest.mock('expo-router', () => ({ useIsFocused: jest.fn(() => true) }));
jest.mock('expo-status-bar', () => ({ StatusBar: jest.fn(() => null) }));
// Готовая замена из пресета теряет свойства.
jest.mock('react-native/Libraries/Components/RefreshControl/RefreshControl', () => ({
  __esModule: true,
  default: jest.fn(() => null),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, right: 5, bottom: 34, left: 7 }),
}));

const focused = jest.mocked(useIsFocused);
const statusBar = jest.mocked(StatusBar);
const refreshControl = RefreshControl as unknown as jest.Mock;

beforeEach(() => {
  focused.mockReturnValue(true);
  statusBar.mockClear();
  refreshControl.mockClear();
});

const screen = (props: Partial<ComponentProps<typeof Screen>> = {}) => (
  <Screen {...props}>
    <Text>Содержимое</Text>
  </Screen>
);

const byId = (container: TestInstance, testID: string) =>
  container.queryAll((node) => node.props.testID === testID)[0];
const scrolls = (container: TestInstance) =>
  container.queryAll((node) => node.type === 'RCTScrollView');

describe('отступы', () => {
  test('полоса под статус-баром цвета topColor, footer над нижней панелью', async () => {
    const { container } = await renderUI(
      screen({ topColor: 'personal', footer: <Text>Записать</Text> }),
    );
    expect(flatStyle(byId(container, 'screen-top'))).toEqual({
      height: 59,
      backgroundColor: palettes.light.personal,
    });
    expect(flatStyle(byId(container, 'screen-footer'))).toEqual({
      paddingTop: 8,
      paddingBottom: 42,
      paddingHorizontal: 20,
    });
    expect(flatStyle(byText(container, 'Содержимое')[0].parent!).paddingBottom).toBe(0);
  });

  test('без footer нижний отступ получает содержимое', async () => {
    const { container, rerender } = await renderUI(screen());
    expect(byId(container, 'screen-footer')).toBeUndefined();
    expect(flatStyle(byText(container, 'Содержимое')[0].parent!).paddingBottom).toBe(34);

    await rerender(screen({ scroll: true }));
    expect(StyleSheet.flatten(scrolls(container)[0].props.contentContainerStyle)).toEqual({
      flexGrow: 1,
      paddingBottom: 34,
    });
  });

  test('bottomInset={false}: вырез снизу не добавляется ни содержимому, ни footer', async () => {
    const { container, rerender } = await renderUI(screen({ bottomInset: false }));
    expect(flatStyle(byText(container, 'Содержимое')[0].parent!).paddingBottom).toBe(0);
    await rerender(screen({ bottomInset: false, footer: <Text>Записать</Text> }));
    expect(flatStyle(byId(container, 'screen-footer')).paddingBottom).toBe(8);
  });

  test('вырезы по бокам отодвигают и содержимое, и footer', async () => {
    const { container } = await renderUI(screen({ footer: <Text>Записать</Text> }));
    const body = byId(container, 'screen-footer').parent!;
    expect(flatStyle(body)).toMatchObject({ paddingLeft: 7, paddingRight: 5 });
    expect(byText(body, 'Содержимое')).toHaveLength(1);
  });

  test('цвет верха по умолчанию равен фону, колонка не шире 480', async () => {
    const { container } = await renderUI(screen({ background: 'goal' }));
    expect(flatStyle(byId(container, 'screen-top')).backgroundColor).toBe(palettes.light.goal);
    expect(flatStyle(byId(container, 'screen-column'))).toMatchObject({
      backgroundColor: palettes.light.goal,
      maxWidth: 480,
      alignSelf: 'center',
    });
  });

  test('при открытой клавиатуре снизу у footer остаётся 8', async () => {
    const listeners = new Map<string, () => void>();
    const spy = jest.spyOn(Keyboard, 'addListener').mockImplementation((event, listener) => {
      listeners.set(event, listener as () => void);
      return { remove: () => listeners.delete(event) } as ReturnType<typeof Keyboard.addListener>;
    });
    const { container, rerender } = await renderUI(screen({ footer: <Text>Записать</Text> }));
    const bottom = () => flatStyle(byId(container, 'screen-footer')).paddingBottom;

    await act(async () => listeners.get('keyboardDidShow')?.());
    expect(bottom()).toBe(8);
    await act(async () => listeners.get('keyboardDidHide')?.());
    expect(bottom()).toBe(42);
    await rerender(null);
    expect(listeners.size).toBe(0);
    spy.mockRestore();
  });
});

describe('прокрутка', () => {
  test('без scroll её нет, со scroll footer остаётся вне её', async () => {
    const { container, rerender } = await renderUI(screen({ footer: <Text>Записать</Text> }));
    expect(scrolls(container)).toHaveLength(0);

    await rerender(screen({ scroll: true, footer: <Text>Записать</Text> }));
    const [scroll] = scrolls(container);
    expect(byText(scroll, 'Содержимое')).toHaveLength(1);
    expect(byText(scroll, 'Записать')).toHaveLength(0);
    expect(byText(container, 'Записать')).toHaveLength(1);
    expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
  });

  test('поле при появлении footer не пересоздаётся', async () => {
    const field = <TextInput testID="field" />;
    const { container, rerender } = await renderUI(<Screen scroll>{field}</Screen>);
    const before = byId(container, 'field');
    await rerender(
      <Screen scroll footer={<Text>Записать</Text>}>
        {field}
      </Screen>,
    );
    expect(byId(container, 'field')).toBe(before);
  });

  test('жест обновления есть только с onRefresh', async () => {
    const onRefresh = jest.fn();
    const { rerender } = await renderUI(screen({ scroll: true }));
    expect(refreshControl).not.toHaveBeenCalled();

    await rerender(screen({ scroll: true, refreshing: true, onRefresh }));
    expect(refreshControl.mock.lastCall?.[0].refreshing).toBe(true);
    await act(async () => refreshControl.mock.lastCall?.[0].onRefresh());
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  test('RefreshScrollView подходит FlatList: жест, строки и ref', async () => {
    const list: { current: FlatList<string> | null } = { current: null };
    const { container } = await renderUI(
      <FlatList
        ref={list}
        data={['Первая', 'Вторая']}
        renderItem={({ item }) => <Text>{item}</Text>}
        keyExtractor={(item) => item}
        renderScrollComponent={(props) => (
          <RefreshScrollView {...props} refreshing={false} onRefresh={() => {}} />
        )}
      />,
    );
    expect(byText(container, 'Вторая')).toHaveLength(1);
    expect(refreshControl).toHaveBeenCalled();
    expect(list.current?.getNativeScrollRef()).toBeTruthy();
    const [scroll] = scrolls(container);
    expect(scroll.props.onScroll).toEqual(expect.any(Function));
  });
});

describe('статус-бар и панель браузера', () => {
  test.each([
    ['personal', 'light'],
    ['savings', 'dark'],
    ['surface', 'dark'],
  ] as const)('на %s значки %s', async (color, style) => {
    await renderUI(<TopBarStyle color={palettes.light[color]} />);
    expect(statusBar.mock.lastCall?.[0]).toMatchObject({ style });
  });

  test('цвет берётся из topColor экрана', async () => {
    await renderUI(screen({ topColor: 'personal' }));
    expect(statusBar.mock.lastCall?.[0]).toMatchObject({ style: 'light' });
  });

  test('экран не в фокусе стиль не задаёт', async () => {
    focused.mockReturnValue(false);
    await renderUI(<TopBarStyle color={palettes.light.personal} />);
    expect(statusBar).not.toHaveBeenCalled();
    const { container } = await renderUI(<WebTopBarStyle color={palettes.light.personal} />);
    expect(container.children).toHaveLength(0);
  });

  test('в вебе meta theme-color равна цвету', async () => {
    const { container } = await renderUI(<WebTopBarStyle color={palettes.light.savings} />);
    const [meta] = container.queryAll((node) => node.type === 'meta');
    expect(meta.props).toMatchObject({ name: 'theme-color', content: '#F2C14E' });
  });
});
