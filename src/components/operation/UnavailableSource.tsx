import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';

/** Траты из копилки ещё нет. Обычная форма списала бы деньги с личного баланса. */
export function UnavailableSource() {
  return (
    <Screen>
      <ScreenHeader left="close" title="Из копилки" />
    </Screen>
  );
}
