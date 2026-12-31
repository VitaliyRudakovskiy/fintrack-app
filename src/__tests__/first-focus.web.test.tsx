import { useFirstFocus } from '@/lib/firstFocus.web';
import { renderUI } from '@/test-utils/render';

function Probe({ focus }: { focus: jest.Mock }) {
  useFirstFocus({ current: { focus } });
  return null;
}

test('фокус ставится при появлении и страницу не прокручивает', async () => {
  const focus = jest.fn();
  await renderUI(<Probe focus={focus} />);
  expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
});
