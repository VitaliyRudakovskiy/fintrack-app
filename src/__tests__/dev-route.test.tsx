import { act, type ComponentType } from 'react';
import { createRoot } from 'test-renderer';

const mockRedirect = jest.fn((_props: { href: string }) => null);
const mockShowcase = jest.fn(() => null);
const mockShowcaseLoaded = jest.fn();

jest.mock('expo-router', () => ({
  Redirect: (props: { href: string }) => mockRedirect(props),
}));

jest.mock('@/components/dev/Showcase', () => {
  mockShowcaseLoaded();
  return { Showcase: () => mockShowcase() };
});

const devGlobal = globalThis as typeof globalThis & { __DEV__: boolean };
const initialDev = devGlobal.__DEV__;

beforeEach(() => {
  jest.clearAllMocks();
});

afterEach(() => {
  devGlobal.__DEV__ = initialDev;
});

async function renderRoute() {
  let Route: ComponentType = () => null;
  jest.isolateModules(() => {
    Route = jest.requireActual<{ default: ComponentType }>('@/app/dev/components').default;
  });
  const root = createRoot();
  await act(async () => root.render(<Route />));
}

test('в разработке маршрут показывает витрину', async () => {
  devGlobal.__DEV__ = true;
  await renderRoute();
  expect(mockShowcase).toHaveBeenCalled();
  expect(mockRedirect).not.toHaveBeenCalled();
});

test('в готовой сборке маршрут ведёт на стартовый экран и не загружает витрину', async () => {
  devGlobal.__DEV__ = false;
  await renderRoute();
  expect(mockRedirect).toHaveBeenCalledWith({ href: '/' });
  expect(mockShowcaseLoaded).not.toHaveBeenCalled();
});
