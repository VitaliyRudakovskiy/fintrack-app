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

test('подпись для диктора отличается от видимой', async () => {
  const { container } = await renderUI(
    <ErrorBanner
      message={TEXT}
      actionLabel="Открыть"
      actionSpoken="Открыть операции"
      onAction={() => {}}
    />,
  );
  const [action] = byRole(container, 'button');
  expect(action.props.accessibilityLabel).toBe('Открыть операции');
  expect(byText(action, 'Открыть')).toHaveLength(1);
});

test('если тексту рядом с действием тесно, действие уходит под него целиком', async () => {
  const { container } = await renderUI(
    <ErrorBanner message={TEXT} actionLabel="Повторить" onAction={() => {}} />,
  );
  expect(flatStyle(byRole(container, 'alert')[0]).flexWrap).toBe('wrap');
  const [message] = byText(container, TEXT);
  expect(message.parent && flatStyle(message.parent)).toMatchObject({
    flexBasis: 110,
    minWidth: 0,
  });
  // Под текстом действие остаётся у правого края.
  expect(flatStyle(byRole(container, 'button')[0])).toMatchObject({
    maxWidth: '100%',
    marginLeft: 'auto',
  });
});

test('подпись без onAction кнопку не рисует', async () => {
  const { container } = await renderUI(<ErrorBanner message={TEXT} actionLabel="Взять" />);
  expect(byRole(container, 'button')).toHaveLength(0);
  expect(byText(container, 'Взять')).toHaveLength(0);
});

test('actionLoading: индикатор вместо подписи, ширина та же, нажатие не проходит', async () => {
  const onAction = jest.fn();
  const banner = (actionLoading: boolean) => (
    <ErrorBanner
      message={TEXT}
      actionLabel="Повторить"
      onAction={onAction}
      actionLoading={actionLoading}
    />
  );
  const { container, rerender } = await renderUI(banner(true));
  const [action] = byRole(container, 'button');
  const label = () => flatStyle(byText(action, 'Повторить')[0].parent!) ?? {};
  const indicators = () => container.queryAll((node) => node.type === 'ActivityIndicator');

  expect(indicators()).toHaveLength(1);
  // Подпись невидима, но место занимает.
  expect(label()).toEqual({ opacity: 0 });
  expect(action.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
  await press(action);
  expect(onAction).not.toHaveBeenCalled();

  await rerender(banner(false));
  expect(indicators()).toHaveLength(0);
  expect(label()).not.toHaveProperty('opacity');
  await press(action);
  expect(onAction).toHaveBeenCalledTimes(1);
});
