import { createContext, use } from 'react';

// Не из @expo-google-fonts/golos-text: там цифры с tabular-nums разной ширины. См. assets/fonts/README.md.
export const fontMap = {
  GolosText_400Regular: require('../../assets/fonts/GolosText_400Regular.ttf'),
  GolosText_500Medium: require('../../assets/fonts/GolosText_500Medium.ttf'),
  GolosText_600SemiBold: require('../../assets/fonts/GolosText_600SemiBold.ttf'),
  GolosText_700Bold: require('../../assets/fonts/GolosText_700Bold.ttf'),
};

export type FontFamily = keyof typeof fontMap;

export const FontsLoadedContext = createContext(false);

export function useFontsLoaded(): boolean {
  return use(FontsLoadedContext);
}
