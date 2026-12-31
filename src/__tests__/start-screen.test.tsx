import { act } from 'react';
import { createRoot } from 'test-renderer';

import StartScreen from '@/app/index';

test('стартовый экран показывает название приложения', async () => {
  const root = createRoot({ textComponentTypes: ['Text', 'RCTText'] });

  await act(async () => {
    root.render(<StartScreen />);
  });

  const texts = root.container.queryAll((node) => node.children.includes('FinTrack'));
  expect(texts).toHaveLength(1);
});
