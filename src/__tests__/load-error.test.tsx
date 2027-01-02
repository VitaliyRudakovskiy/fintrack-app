import { AccessibilityInfo } from 'react-native';

import { LoadError } from '@/components/ui/LoadError';
import { byRole, byText, flatStyle, press, renderUI } from '@/test-utils/render';

const announce = jest.mocked(AccessibilityInfo.announceForAccessibility);
const onRetry = jest.fn();

beforeEach(() => {
  onRetry.mockClear();
  announce.mockClear();
});

describe.each(['screen', 'inline'] as const)('%s', (variant) => {
  test('тексты, объявление и повтор', async () => {
    const { container } = await renderUI(<LoadError variant={variant} onRetry={onRetry} />);
    const [alert] = byRole(container, 'alert');
    expect(byText(alert, 'Не удалось загрузить')).toHaveLength(1);
    expect(announce.mock.calls).toEqual([['Не удалось загрузить']]);
    expect(byText(container, 'Повторить')).toHaveLength(1);
    await press(byRole(container, 'button')[0]);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  test('во время повтора виден индикатор, нажатия не проходят', async () => {
    const { container } = await renderUI(
      <LoadError variant={variant} retrying onRetry={onRetry} />,
    );
    const [button] = byRole(container, 'button');
    expect(container.queryAll((node) => node.type === 'ActivityIndicator')).toHaveLength(1);
    expect(byText(container, 'Не удалось загрузить')).toHaveLength(1);
    await press(button);
    expect(onRetry).not.toHaveBeenCalled();
    // Настоящий disabled в вебе снял бы фокус, и повторить второй раз с клавиатуры не вышло бы.
    expect(button.props.accessibilityState).toMatchObject({ disabled: true });
    expect(button.props.onStartShouldSetResponder()).toBe(true);
  });
});

test.each([
  ['surface', '#14211D', '#1B4D3E'],
  ['goal', '#11293E', '#11293E'],
] as const)('на слое %s текст и кнопка его цветов', async (tone, text, action) => {
  const { container } = await renderUI(
    <LoadError variant="screen" tone={tone} onRetry={onRetry} />,
  );
  const color = (what: string) => flatStyle(byText(container, what)[0]).color;
  expect([color('Не удалось загрузить'), color('Повторить')]).toEqual([text, action]);
});
