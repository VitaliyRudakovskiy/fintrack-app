import { blockedProps, selectionProps, spokenSelectedProps } from '@/lib/a11y.web';

test('в вебе выбор кнопки объявляет aria-pressed', () => {
  expect(selectionProps(true)).toEqual({ 'aria-pressed': true });
  expect(selectionProps(false)).toEqual({ 'aria-pressed': false });
});

test('выбранная строка без нажатия: выбор входит в подпись', () => {
  expect(spokenSelectedProps('Кафе, 11')).toEqual({ role: 'img', 'aria-label': 'Кафе, 11, выбрано' });
});

test('блокировка кнопки ставит и снимает aria-disabled на самом узле', () => {
  const node = { setAttribute: jest.fn(), removeAttribute: jest.fn() };
  const apply = (blocked: boolean, target: typeof node | null) =>
    (blockedProps(blocked) as { ref: (host: typeof node | null) => void }).ref(target);

  apply(true, node);
  expect(node.setAttribute.mock.calls).toEqual([['aria-disabled', 'true']]);
  expect(node.removeAttribute).not.toHaveBeenCalled();
  apply(false, node);
  expect(node.removeAttribute.mock.calls).toEqual([['aria-disabled']]);
  expect(() => apply(true, null)).not.toThrow();
  // Свойством его передавать нельзя: Pressable затрёт, а View сделает настоящим disabled.
  expect(Object.keys(blockedProps(true))).toEqual(['ref']);
});
