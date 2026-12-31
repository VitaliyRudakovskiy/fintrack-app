import type { TestInstance } from 'test-renderer';

import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { spaceKeyProps } from '@/lib/spaceKey';
import * as spaceKeyWeb from '@/lib/spaceKey.web';
import { byRole, byText, flatStyle, press, renderUI } from '@/test-utils/render';

const OPTIONS = [
  { value: 'expense', label: 'Расход' },
  { value: 'income', label: 'Доход' },
] as const;

const onChange = jest.fn();

beforeEach(() => {
  onChange.mockClear();
});

const tabs = (container: TestInstance) =>
  byRole(container, 'tab').map((node, index) => {
    const text = flatStyle(byText(container, OPTIONS[index].label)[0]);
    return {
      background: flatStyle(node).backgroundColor,
      font: text.fontFamily,
      color: text.color,
      selected: node.props.accessibilityState?.selected,
    };
  });

const LOOKS = {
  surface: [
    { background: '#FFFFFF', font: 'GolosText_600SemiBold', color: '#14211D', selected: true },
    { background: undefined, font: 'GolosText_500Medium', color: '#4F5E58', selected: false },
  ],
  personal: [
    { background: '#FFFFFF', font: 'GolosText_600SemiBold', color: '#1B4D3E', selected: true },
    { background: undefined, font: 'GolosText_500Medium', color: '#FFFFFF', selected: false },
  ],
};

test.each(['surface', 'personal'] as const)(
  '%s: подложка, жирный текст и признак выбора у одной вкладки',
  async (variant) => {
    const [selected, other] = LOOKS[variant];
    const props = { options: OPTIONS, variant, onChange };
    const { container, rerender } = await renderUI(<SegmentedControl {...props} value="expense" />);
    expect(tabs(container)).toEqual([selected, other]);
    await rerender(<SegmentedControl {...props} value="income" />);
    expect(tabs(container)).toEqual([other, selected]);
  },
);

test('высота 48, вкладка 44', async () => {
  const { container } = await renderUI(
    <SegmentedControl options={OPTIONS} value="expense" onChange={onChange} />,
  );
  const [list] = byRole(container, 'tablist');
  expect(flatStyle(list)).toMatchObject({
    minHeight: 48,
    borderRadius: 14,
    padding: 2,
    backgroundColor: '#E7ECE9',
  });
  expect(byRole(list, 'tab')).toHaveLength(2);
  byRole(list, 'tab').forEach((tab) => {
    expect(flatStyle(tab)).toMatchObject({ minHeight: 44, borderRadius: 12 });
  });
});

test('onChange получает другую вкладку, на выбранной молчит', async () => {
  const { container } = await renderUI(
    <SegmentedControl options={OPTIONS} value="expense" onChange={onChange} />,
  );
  await press(byRole(container, 'tab')[0]);
  expect(onChange).not.toHaveBeenCalled();
  await press(byRole(container, 'tab')[1]);
  expect(onChange.mock.calls).toEqual([['income']]);
});

test('неактивный бледный и не переключается', async () => {
  const { container } = await renderUI(
    <SegmentedControl options={OPTIONS} value="expense" disabled onChange={onChange} />,
  );
  expect(flatStyle(byRole(container, 'tablist')[0]).opacity).toBe(0.4);
  await press(byRole(container, 'tab')[1]);
  expect(onChange).not.toHaveBeenCalled();
});

describe('пробел', () => {
  test('в приложении обработчика нет', () => {
    expect(spaceKeyProps(jest.fn())).toEqual({});
  });

  test('в вебе нажимает один раз и не прокручивает страницу', () => {
    const onPress = jest.fn();
    const preventDefault = jest.fn();
    const { onKeyDown } = spaceKeyWeb.spaceKeyProps(onPress);
    onKeyDown({ key: ' ', repeat: false, preventDefault });
    expect(onPress).toHaveBeenCalledTimes(1);
    onKeyDown({ key: ' ', repeat: true, preventDefault });
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(preventDefault).toHaveBeenCalledTimes(2);

    onKeyDown({ key: 'Enter', repeat: false, preventDefault });
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(preventDefault).toHaveBeenCalledTimes(2);
  });
});
