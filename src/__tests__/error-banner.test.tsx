import { AccessibilityInfo } from 'react-native';

import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { byRole, byText, flatStyle, press, renderUI } from '@/test-utils/render';

const announce = jest.mocked(AccessibilityInfo.announceForAccessibility);

beforeEach(() => {
  announce.mockClear();
});

const TEXT = 'Неверный логин или пароль';

test('вид из макета', async () => {
  const { container } = await renderUI(<ErrorBanner message={TEXT} />);
  const [banner] = byRole(container, 'alert');
  expect(flatStyle(banner)).toMatchObject({
    backgroundColor: '#F8E1DD',
    borderRadius: 14,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 6,
    gap: 10,
  });
  expect(flatStyle(byText(banner, TEXT)[0])).toMatchObject({
    color: '#AE3225',
    fontSize: 14,
    fontFamily: 'GolosText_600SemiBold',
  });
});

test('объявляется при появлении и смене текста, а не при каждой отрисовке', async () => {
  const { rerender } = await renderUI(<ErrorBanner message={TEXT} />);
  await rerender(<ErrorBanner message={TEXT} />);
  expect(announce.mock.calls).toEqual([[TEXT]]);
  await rerender(<ErrorBanner message="Нет ответа" />);
  expect(announce.mock.calls).toEqual([[TEXT], ['Нет ответа']]);
});

test.each([
  [undefined, 'warning-circle-fill'],
  ['warning-circle', 'warning-circle-fill'],
  ['wifi-slash', 'wifi-slash-regular'],
] as const)('icon %s рисует %s', async (icon, glyph) => {
  const { container } = await renderUI(<ErrorBanner message={TEXT} icon={icon} />);
  const [node] = container.queryAll(
    (item) => item.props.testID === `phosphor-react-native-${glyph}`,
  );
  expect(node.props).toMatchObject({ width: 22, color: '#AE3225' });
});

test('действие: область 44, нажатие вызывает onAction', async () => {
  const onAction = jest.fn();
  const { container } = await renderUI(
    <ErrorBanner message="Не хватает 150,00" actionLabel="Взять 3 450,00" onAction={onAction} />,
  );
  const [action] = byRole(container, 'button');
  expect(flatStyle(action)).toMatchObject({
    minWidth: 44,
    minHeight: 44,
    marginVertical: -6,
    flexShrink: 0,
  });
  expect(flatStyle(byText(action, 'Взять 3 450,00')[0])).toMatchObject({ fontSize: 15 });
  await press(action);
  expect(onAction).toHaveBeenCalledTimes(1);
});

test('подпись без onAction кнопку не рисует', async () => {
  const { container } = await renderUI(<ErrorBanner message={TEXT} actionLabel="Взять" />);
  expect(byRole(container, 'button')).toHaveLength(0);
  expect(byText(container, 'Взять')).toHaveLength(0);
});
