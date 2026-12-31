import { Redirect } from 'expo-router';

export default function DevComponentsRoute() {
  // Только require внутри if: статический import оставил бы витрину и примеры в готовой сборке.
  if (__DEV__) {
    const { Showcase } = require('@/components/dev/Showcase');
    return <Showcase />;
  }
  return <Redirect href="/" />;
}
