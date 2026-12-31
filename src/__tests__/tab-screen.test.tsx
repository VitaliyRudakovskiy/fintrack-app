import { Text } from 'react-native';

import { TabScreen } from '@/components/navigation/TabScreen';
import { useSnackbarOffset } from '@/components/ui/Snackbar';
import { byText, flatStyle, renderUI } from '@/test-utils/render';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('@/components/ui/Snackbar', () => ({ useSnackbarOffset: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }),
}));

test('нижний вырез занимает меню, сообщения стоят над ним', async () => {
  const { container } = await renderUI(
    <TabScreen topColor="personal">
      <Text>Содержимое</Text>
    </TabScreen>,
  );
  expect(flatStyle(byText(container, 'Содержимое')[0].parent!).paddingBottom).toBe(0);
  // Меню 60 и вырез 34.
  expect(useSnackbarOffset).toHaveBeenLastCalledWith(94);
  const [top] = container.queryAll((node) => node.props.testID === 'screen-top');
  expect(flatStyle(top)).toEqual({ height: 59, backgroundColor: '#1B4D3E' });
});
