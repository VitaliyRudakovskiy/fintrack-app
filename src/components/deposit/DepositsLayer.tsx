import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { LayerStack, MoneyLayer, useLayerColors } from '@/components/ui/MoneyLayer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { spokenTextProps } from '@/lib/spokenText';
import { spacing } from '@/theme/layout';

const NAME = { width: 180, height: 29 };
const CAPTION = { width: 190, height: 20 };

type DepositsLayerProps = {
  tone: 'savings' | 'goal';
  /** undefined: ещё загружается; null: не загрузилось, строки нет. */
  name: string | null | undefined;
  caption: string | null | undefined;
};

/** Верх истории: чьи пополнения и сколько сейчас накоплено. */
export function DepositsLayer({ tone, name, caption }: DepositsLayerProps) {
  const { text, textSecondary } = useLayerColors(tone);
  return (
    <LayerStack roundedBottom>
      <MoneyLayer tone={tone}>
        <ScreenHeader title="Пополнения" color={text} />
        <View style={styles.texts}>
          {name === undefined ? (
            <Skeleton {...NAME} tone={tone} />
          ) : name === null ? null : (
            <AppText variant="title" color={text} accessibilityRole="header">
              {name}
            </AppText>
          )}
          {caption === undefined ? (
            <Skeleton {...CAPTION} tone={tone} />
          ) : caption === null ? null : (
            <AppText {...spokenTextProps(caption)} variant="labelText" color={textSecondary}>
              {caption}
            </AppText>
          )}
        </View>
      </MoneyLayer>
    </LayerStack>
  );
}

const styles = StyleSheet.create({
  texts: {
    gap: spacing['space-4'],
    paddingTop: spacing['space-12'],
    paddingHorizontal: spacing['space-20'],
    paddingBottom: spacing['space-20'],
  },
});
