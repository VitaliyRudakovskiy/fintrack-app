import { selectionProps } from '@/lib/a11y.web';

test('в вебе выбор кнопки объявляет aria-pressed', () => {
  expect(selectionProps(true)).toEqual({ 'aria-pressed': true });
  expect(selectionProps(false)).toEqual({ 'aria-pressed': false });
});
