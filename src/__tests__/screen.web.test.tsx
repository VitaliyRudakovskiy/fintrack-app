import { act, type ComponentRef } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { KeyboardArea } from '@/components/ui/KeyboardArea.web';
import { RefreshScrollView } from '@/components/ui/RefreshScrollView.web';
import { usePullToRefresh } from '@/components/ui/usePullToRefresh';
import { byText, flatStyle, renderUI } from '@/test-utils/render';
import { useDocumentColorScheme } from '@/theme/documentTheme.web';

jest.mock('@/components/ui/usePullToRefresh', () => ({ usePullToRefresh: jest.fn() }));

const pull = jest.mocked(usePullToRefresh);

describe('RefreshScrollView', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  const onRefresh = () => {};
  const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
  const indicator = (container: TestInstance) =>
    container.queryAll((node) => node.props.testID === 'refresh-indicator')[0];
  const look = (container: TestInstance) => {
    const { opacity, transform } = indicator(container).props.jestAnimatedStyle.value;
    return [opacity, Math.round(transform[0].translateY)];
  };

  test('индикатор спрятан, идёт за пальцем и ждёт конца обновления', async () => {
    const view = (refreshing: boolean) => (
      <RefreshScrollView refreshing={refreshing} onRefresh={onRefresh} />
    );
    const { container, rerender } = await renderUI(view(false));
    await wait(400);
    expect(look(container)).toEqual([0, -40]);

    await act(async () => pull.mock.lastCall?.[1].onMove(64));
    await wait(50);
    expect(look(container)).toEqual([1, 16]);

    await act(async () => pull.mock.lastCall?.[1].onEnd());
    await rerender(view(true));
    await wait(1000);
    expect(look(container)).toEqual([1, 16]);

    await rerender(view(false));
    await wait(400);
    expect(look(container)).toEqual([0, -40]);
  });

  test('обновление уже идёт: после жеста индикатор возвращается на место ожидания', async () => {
    const { container } = await renderUI(<RefreshScrollView refreshing onRefresh={onRefresh} />);
    await wait(1000);
    expect(look(container)).toEqual([1, 16]);
    await act(async () => pull.mock.lastCall?.[1].onMove(10));
    await act(async () => pull.mock.lastCall?.[1].onEnd());
    await wait(1000);
    expect(look(container)).toEqual([1, 16]);
  });

  test('без onRefresh индикатора нет', async () => {
    const { container } = await renderUI(<RefreshScrollView />);
    expect(indicator(container)).toBeUndefined();
    expect(pull.mock.lastCall?.[1].onRefresh).toBeUndefined();
  });

  test('ref и события списка доходят до прокрутки, style до внешней рамки', async () => {
    const ref: { current: ComponentRef<typeof ScrollView> | null } = { current: null };
    const events = { onScroll: jest.fn(), onLayout: jest.fn() };
    const onContentSizeChange = jest.fn();
    const { container } = await renderUI(
      <RefreshScrollView
        ref={ref}
        {...events}
        onContentSizeChange={onContentSizeChange}
        style={{ marginTop: 5 }}
      >
        <Text>Строка</Text>
      </RefreshScrollView>,
    );
    expect(typeof ref.current?.scrollTo).toBe('function');
    expect(pull.mock.lastCall?.[0].current).toBe(ref.current);
    const [scroll] = container.queryAll((node) => node.type === 'RCTScrollView');
    expect(scroll.props).toMatchObject({ ...events, onContentSizeChange });
    expect(byText(scroll, 'Строка')).toHaveLength(1);
    expect(flatStyle(scroll)).toMatchObject({
      scrollbarGutter: 'stable',
      overscrollBehaviorY: 'contain',
    });
    expect(flatStyle(scroll)).not.toHaveProperty('marginTop');
    expect(flatStyle(container.children[0] as TestInstance).marginTop).toBe(5);
  });
});

describe('страница', () => {
  const names = ['visualViewport', 'innerHeight', 'document'] as const;
  const originals = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name));
  const define = (name: string, value: unknown) =>
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });

  afterEach(() => {
    names.forEach((name, index) => {
      const original = originals[index];
      if (original) Object.defineProperty(globalThis, name, original);
      else Reflect.deleteProperty(globalThis, name);
    });
  });

  test('KeyboardArea поднимает содержимое по visualViewport', async () => {
    const viewport = Object.assign(new EventTarget(), { height: 844, offsetTop: 0, scale: 1 });
    define('visualViewport', viewport);
    define('innerHeight', 844);
    define('document', { activeElement: null });
    const { container } = await renderUI(
      <KeyboardArea>{(open) => <Text>{open ? 'Открыта' : 'Закрыта'}</Text>}</KeyboardArea>,
    );
    const area = container.children[0] as TestInstance;
    const change = (type: string, props: object) =>
      act(async () => {
        Object.assign(viewport, props);
        viewport.dispatchEvent(new Event(type));
      });

    expect(flatStyle(area).paddingBottom).toBe(0);
    await change('resize', { height: 508 });
    expect(flatStyle(area).paddingBottom).toBe(336);
    expect(byText(container, 'Открыта')).toHaveLength(1);
    await change('scroll', { offsetTop: 100 });
    expect(flatStyle(area).paddingBottom).toBe(236);
    await change('resize', { height: 844, offsetTop: 0 });
    expect(flatStyle(area).paddingBottom).toBe(0);
    expect(byText(container, 'Закрыта')).toHaveLength(1);
  });

  test('KeyboardArea показывает своё поле в фокусе, чужое не трогает', async () => {
    const viewport = Object.assign(new EventTarget(), { height: 844, offsetTop: 0, scale: 1 });
    const field = { scrollIntoView: jest.fn() };
    const other = { scrollIntoView: jest.fn() };
    const page: { activeElement: object } = { activeElement: other };
    define('visualViewport', viewport);
    define('innerHeight', 844);
    define('document', page);
    const host = View.prototype as unknown as { contains?: (node: object) => boolean };
    host.contains = (node) => node === field;
    await renderUI(<KeyboardArea>{() => null}</KeyboardArea>);
    const resize = (height: number) =>
      act(async () => {
        viewport.height = height;
        viewport.dispatchEvent(new Event('resize'));
      });

    await resize(508);
    expect(other.scrollIntoView).not.toHaveBeenCalled();
    page.activeElement = field;
    await resize(500);
    expect(field.scrollIntoView.mock.calls).toEqual([[{ block: 'nearest' }]]);
    await resize(844);
    expect(field.scrollIntoView).toHaveBeenCalledTimes(1);
    delete host.contains;
  });

  test('KeyboardArea показывает поле, когда под клавиатуру сжалась сама страница', async () => {
    const viewport = Object.assign(new EventTarget(), { height: 844, offsetTop: 0, scale: 1 });
    const field = { scrollIntoView: jest.fn() };
    define('visualViewport', viewport);
    define('innerHeight', 844);
    define('document', { activeElement: field });
    const host = View.prototype as unknown as { contains?: () => boolean };
    host.contains = () => true;
    await renderUI(<KeyboardArea>{() => null}</KeyboardArea>);
    const resize = (height: number) =>
      act(async () => {
        viewport.height = height;
        define('innerHeight', height);
        viewport.dispatchEvent(new Event('resize'));
      });

    expect(field.scrollIntoView).not.toHaveBeenCalled();
    await resize(360);
    expect(field.scrollIntoView.mock.calls).toEqual([[{ block: 'nearest' }]]);
    await resize(844);
    expect(field.scrollIntoView).toHaveBeenCalledTimes(1);
    delete host.contains;
  });

  test('color-scheme страницы равна теме', async () => {
    const style = { colorScheme: '' };
    define('document', { documentElement: { style } });
    function Probe({ scheme }: { scheme: 'light' | 'dark' }) {
      useDocumentColorScheme(scheme);
      return null;
    }
    const { rerender } = await renderUI(<Probe scheme="dark" />);
    expect(style.colorScheme).toBe('dark');
    await rerender(<Probe scheme="light" />);
    expect(style.colorScheme).toBe('light');
  });
});
