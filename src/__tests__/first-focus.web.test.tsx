import { useState } from 'react';

import { useFirstFocus } from '@/lib/firstFocus.web';
import { renderUI } from '@/test-utils/render';

function Probe({ focus, shown = false }: { focus: jest.Mock; shown?: boolean }) {
  const [target] = useState({ current: { focus } });
  useFirstFocus(target, shown);
  return null;
}

test('фокус ставится при появлении и страницу не прокручивает', async () => {
  const focus = jest.fn();
  await renderUI(<Probe focus={focus} />);
  expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
});

test('повторяется, когда окно стало активным, и больше не ставится', async () => {
  const focus = jest.fn();
  const { rerender } = await renderUI(<Probe focus={focus} />);
  await rerender(<Probe focus={focus} />);
  expect(focus).toHaveBeenCalledTimes(1);
  await rerender(<Probe focus={focus} shown />);
  expect(focus).toHaveBeenCalledTimes(2);
  await rerender(<Probe focus={focus} shown />);
  expect(focus).toHaveBeenCalledTimes(2);
});
