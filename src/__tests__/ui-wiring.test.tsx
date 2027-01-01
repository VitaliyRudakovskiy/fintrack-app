// Платформенные файлы проверены отдельно; здесь то, что компоненты их действительно подключают.
import { act, useEffect, useLayoutEffect, type ComponentRef } from 'react';
import type { ScrollView, View } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { AmountText } from '@/components/ui/AmountText';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Chip, ChipRow } from '@/components/ui/Chip';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { widthBeforePaint } from '@/components/ui/layoutWidth';
import { NumericKeypad } from '@/components/ui/NumericKeypad';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SnackbarProvider, useSnackbar } from '@/components/ui/Snackbar';
import { TabBar } from '@/components/ui/TabBar';
import { TextField } from '@/components/ui/TextField';
import { useDragScroll } from '@/components/ui/useDragScroll';
import { useKeypadKeyboard } from '@/components/ui/useKeypadKeyboard';
import { useFirstFocus } from '@/lib/firstFocus';
import { byRole, byText, flatStyle, renderUI } from '@/test-utils/render';

jest.mock('@/components/ui/useKeypadKeyboard', () => ({ useKeypadKeyboard: jest.fn() }));
jest.mock('@/components/ui/keypadStyle', () =>
  jest.requireActual('@/components/ui/keypadStyle.web'),
);
jest.mock('@/components/ui/gestureStyle', () =>
  jest.requireActual('@/components/ui/gestureStyle.web'),
);
jest.mock('@/components/ui/snackbarTiming', () =>
  jest.requireActual('@/components/ui/snackbarTiming.web'),
);
jest.mock('@/lib/firstFocus', () => ({ useFirstFocus: jest.fn() }));
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn(), useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/lib/spaceKey', () => jest.requireActual('@/lib/spaceKey.web'));
jest.mock('@/lib/fieldA11y', () => jest.requireActual('@/lib/fieldA11y.web'));
jest.mock('@/components/ui/useDragScroll', () => ({
  useDragScroll: jest.fn(),
  dragScrollStyle: { userSelect: 'none' },
}));
jest.mock('@/components/ui/layoutWidth', () => ({
  layoutWidth: jest.fn(),
  widthBeforePaint: jest.fn(),
}));

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 360, height: 640, scale: 2, fontScale: 1 }),
}));

const onChange = jest.fn();

beforeEach(() => {
  onChange.mockClear();
});

describe('NumericKeypad', () => {
  const keyboard = jest.mocked(useKeypadKeyboard);

  test('физическая клавиатура получает те же клавиши и признак disabled', async () => {
    const { rerender } = await renderUI(<NumericKeypad value="4" onChange={onChange} />);
    const [press, disabled] = keyboard.mock.lastCall ?? [];
    expect(disabled).toBe(false);
    await act(async () => press?.('2'));
    expect(onChange.mock.calls).toEqual([['42']]);

    await rerender(<NumericKeypad value="4" disabled onChange={onChange} />);
    expect(keyboard.mock.lastCall?.[1]).toBe(true);
  });

  test('двойное касание не увеличивает страницу', async () => {
    const { container } = await renderUI(<NumericKeypad value="" onChange={onChange} />);
    expect(flatStyle(container.children[0] as TestInstance)).toMatchObject({
      touchAction: 'manipulation',
      userSelect: 'none',
    });
  });
});

test('TabBar: двойное касание не увеличивает страницу, долгое не выделяет подпись', async () => {
  const { container } = await renderUI(
    <TabBar active="home" onSelect={() => {}} onAdd={() => {}} />,
  );
  expect(flatStyle(container.children[0] as TestInstance)).toMatchObject({
    touchAction: 'manipulation',
    userSelect: 'none',
  });
});

describe('SegmentedControl', () => {
  const control = (disabled: boolean) => (
    <SegmentedControl
      options={[
        { value: 'expense', label: 'Расход' },
        { value: 'income', label: 'Доход' },
      ]}
      value="expense"
      disabled={disabled}
      onChange={onChange}
    />
  );
  const space = { key: ' ', repeat: false, preventDefault: () => {} };

  test('пробел выбирает вкладку, у неактивного обработчика нет', async () => {
    const { container, rerender } = await renderUI(control(false));
    await act(async () => byRole(container, 'tab')[1].props.onKeyDown(space));
    expect(onChange.mock.calls).toEqual([['income']]);
    await rerender(control(true));
    expect(byRole(container, 'tab')[1].props.onKeyDown).toBeUndefined();
  });
});

test('ChipRow отдаёт useDragScroll свою прокрутку', async () => {
  let node: ComponentRef<typeof ScrollView> | null | undefined;
  jest.mocked(useDragScroll).mockImplementation((ref) => {
    useLayoutEffect(() => {
      node = ref.current;
    });
  });
  const { container } = await renderUI(
    <ChipRow>
      <Chip label="Копилка" onPress={() => {}} />
    </ChipRow>,
  );
  expect(typeof node?.scrollTo).toBe('function');
  const [row] = container.queryAll((item) => item.type === 'RCTScrollView');
  expect(flatStyle(row)).toMatchObject({ userSelect: 'none' });
});

test('AmountText берёт ширину рамки и измерителя до отрисовки', async () => {
  const measured: (ComponentRef<typeof View> | null)[] = [];
  jest.mocked(widthBeforePaint).mockImplementation((node) => {
    measured.push(node);
    // Сначала спрашивают рамку, потом измеритель.
    return measured.length % 2 === 1 ? 320 : 400;
  });
  const { container, rerender } = await renderUI(
    <AmountText cents={-999999999} variant="amountHero" />,
  );
  // 56 × 320 / 400: размер верный без единого onLayout.
  const visible = () => container.queryAll((node) => node.props.numberOfLines === 1)[1];
  expect(flatStyle(visible()).fontSize).toBe(44);
  expect(measured[0] !== null && measured[1] !== null && measured[0] !== measured[1]).toBe(true);

  const before = measured.length;
  await rerender(<AmountText cents={-999999998} variant="amountHero" />);
  expect(measured.length).toBeGreaterThan(before);
});

describe('TextField', () => {
  const input = (container: TestInstance) =>
    container.queryAll((node) => 'secureTextEntry' in node.props)[0];

  test.each(['hint', 'error'] as const)('поле ссылается на свой %s по id', async (kind) => {
    const { container } = await renderUI(
      <TextField label="Логин" value="" onChangeText={onChange} {...{ [kind]: 'Пояснение' }} />,
    );
    const { id } = byText(container, 'Пояснение')[0].props;
    expect(id).toEqual(expect.any(String));
    expect(input(container).props['aria-describedby']).toBe(id);
  });

  test('autoComplete доходит до поля', async () => {
    const { container } = await renderUI(
      <TextField label="Логин" value="" autoComplete="username" onChangeText={onChange} />,
    );
    expect(input(container).props.autoComplete).toBe('username');
  });
});

const byId = (container: TestInstance, testID: string) =>
  container.queryAll((node) => node.props.testID === testID)[0];
const scrollStyle = (container: TestInstance) =>
  flatStyle(container.queryAll((node) => node.type === 'RCTScrollView')[0]);

test('BottomSheet: протяжка шапки и прокрутка содержимого не достаются странице', async () => {
  const { container } = await renderUI(
    <BottomSheet visible title="Фильтры" onClose={() => {}}>
      {null}
    </BottomSheet>,
  );
  expect(flatStyle(byId(container, 'sheet-header'))).toMatchObject({ touchAction: 'none' });
  expect(scrollStyle(container)).toMatchObject({ overscrollBehavior: 'contain' });
});

test('ConfirmDialog: прокрутка не достаётся странице, первый фокус отдан заголовку', async () => {
  let target: unknown;
  jest.mocked(useFirstFocus).mockImplementation((ref) => {
    useLayoutEffect(() => {
      target = ref.current;
    });
  });
  const { container } = await renderUI(
    <ConfirmDialog
      visible
      title="Удалить?"
      message="Восстановить нельзя."
      confirmLabel="Удалить"
      confirmVariant="danger"
      cancelLabel="Оставить"
      onConfirm={() => {}}
      onCancel={() => {}}
    />,
  );
  expect(scrollStyle(container)).toMatchObject({ overscrollBehavior: 'contain' });
  expect(target).toMatchObject({ props: { testID: 'dialog-title' } });

  // Поверх панели фокус держит она, пока окно не станет активным.
  const shown = () => jest.mocked(useFirstFocus).mock.lastCall?.[1];
  expect(shown()).toBe(false);
  const [modal] = container.queryAll((node) => 'onRequestClose' in node.props);
  await act(async () => modal.props.onShow());
  expect(shown()).toBe(true);
});

describe('Snackbar', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  function Show() {
    const { show } = useSnackbar();
    useEffect(() => show({ message: 'Расход записан', tone: 'success' }), [show]);
    return null;
  }
  const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

  test('протяжка не прокручивает страницу, курсор держит отсчёт', async () => {
    const { container } = await renderUI(
      <SnackbarProvider>
        <Show />
      </SnackbarProvider>,
    );
    const message = () => byId(container, 'snackbar');
    expect(flatStyle(message())).toMatchObject({ touchAction: 'none', userSelect: 'none' });

    await act(async () =>
      message().props.onPointerEnter({ nativeEvent: { pointerType: 'mouse' } }),
    );
    await wait(60000);
    expect(flatStyle(message()).pointerEvents).toBe('auto');

    await act(async () => message().props.onPointerLeave());
    await wait(5999);
    expect(flatStyle(message()).pointerEvents).toBe('auto');
    await wait(1);
    expect(flatStyle(message()).pointerEvents).toBe('none');
  });
});
