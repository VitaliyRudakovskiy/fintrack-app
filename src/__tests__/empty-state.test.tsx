import { EmptyState } from '@/components/ui/EmptyState';
import { byRole, byText, flatStyle, press, renderUI } from '@/test-utils/render';

const TITLE = 'За эти даты ничего не нашлось';
const MESSAGE = 'Уберите часть фильтров или выберите другой период.';

test('вид из макета', async () => {
  const { container } = await renderUI(
    <EmptyState icon="magnifying-glass" title={TITLE} message={MESSAGE} />,
  );
  const [glyph] = container.queryAll(
    (node) => node.props.testID === 'phosphor-react-native-magnifying-glass-regular',
  );
  expect(glyph.props).toMatchObject({ width: 40, color: '#5A6862' });
  expect(flatStyle(byText(container, TITLE)[0])).toMatchObject({
    fontSize: 20,
    color: '#14211D',
    textAlign: 'center',
  });
  expect(flatStyle(byText(container, MESSAGE)[0])).toMatchObject({
    fontSize: 16,
    color: '#4F5E58',
    textAlign: 'center',
  });
});

test('с действием нажатие вызывает onAction', async () => {
  const onAction = jest.fn();
  const { container } = await renderUI(
    <EmptyState icon="tag" title={TITLE} actionLabel="Сбросить фильтры" onAction={onAction} />,
  );
  await press(byRole(container, 'button')[0]);
  expect(onAction).toHaveBeenCalledTimes(1);
});

test.each([
  ['ничего', {}],
  ['только подпись', { actionLabel: 'Сбросить фильтры' }],
  ['только onAction', { onAction: () => {} }],
])('кнопки нет: %s', async (_name, props) => {
  const { container } = await renderUI(<EmptyState icon="tag" title={TITLE} {...props} />);
  expect(byRole(container, 'button')).toHaveLength(0);
});
