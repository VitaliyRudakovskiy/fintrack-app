import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { LayerStack, MoneyLayer, useLayerColors, type LayerTone } from '@/components/ui/MoneyLayer';
import { radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import type { DemoSection } from './types';

const STRIP = 28;
const LAYER_TOP = 18;
const LAYER_BOTTOM = 14;
const SUM_GAP = 2;
const TONES: readonly LayerTone[] = ['personal', 'savings', 'goal', 'surface', 'surface2'];

function Sum({ tone, label, amount }: { tone: LayerTone; label: string; amount: string }) {
  const { text, textSecondary } = useLayerColors(tone);
  return (
    <View style={styles.sum}>
      <AppText variant="label" color={textSecondary}>
        {label}
      </AppText>
      <AppText variant="amountRow" color={text}>
        {amount}
      </AppText>
    </View>
  );
}

function Plate({ tone }: { tone: LayerTone }) {
  const { colors } = useTheme();
  const { text, plate, line } = useLayerColors(tone);
  return (
    <View
      style={[
        styles.plate,
        { backgroundColor: colors[plate] },
        line && { borderBottomWidth: 1, borderBottomColor: colors[line] },
      ]}
    >
      <AppText variant="label" color={text}>
        {tone}
      </AppText>
    </View>
  );
}

function MoneyLayerDemo() {
  const { colors } = useTheme();
  const [savings, setSavings] = useState(true);
  const [calls, setCalls] = useState(0);

  return (
    <ScrollView style={{ backgroundColor: colors.surface }}>
      <LayerStack>
        <MoneyLayer tone="personal">
          <View style={styles.hero}>
            <AppText variant="label" color="on-personal-2">
              Мой баланс, BYN
            </AppText>
            <AppText variant="amountHero" color="on-personal">
              {'1\u00A0284,50'}
            </AppText>
            <AppText variant="label" color="on-personal-2">
              Зарплата через 6 дней, 5 января
            </AppText>
          </View>
        </MoneyLayer>
        {savings ? (
          <MoneyLayer tone="savings">
            <View style={styles.layer}>
              <Sum tone="savings" label="Общая копилка" amount={'3\u00A0450,00'} />
              <Button title="Пополнить" variant="savings" size="small" onPress={() => {}} />
            </View>
          </MoneyLayer>
        ) : null}
        <MoneyLayer
          tone="goal"
          accessibilityLabel="3 цели, 4080 рублей"
          onPress={() => setCalls(calls + 1)}
        >
          <View style={styles.layer}>
            <Sum tone="goal" label="3 цели" amount={'4\u00A0080,00'} />
            <Icon name="caret-right" color="on-goal" />
          </View>
        </MoneyLayer>
        <MoneyLayer tone="surface">
          <View style={styles.content}>
            <AppText variant="headline">Последние операции</AppText>
            <AppText variant="body">{`Цели нажаты раз: ${calls}`}</AppText>
            <Chip label="Копилка" selected={savings} onPress={() => setSavings(!savings)} />
          </View>
        </MoneyLayer>
      </LayerStack>

      <LayerStack>
        <MoneyLayer tone="personal">
          <View style={styles.hero}>
            <AppText variant="amountHero" color="on-personal">
              FinTrack
            </AppText>
          </View>
        </MoneyLayer>
        <MoneyLayer tone="savings">
          <View style={styles.strip} />
        </MoneyLayer>
        <MoneyLayer tone="goal">
          <View style={styles.strip} />
        </MoneyLayer>
        <MoneyLayer tone="surface">
          <View style={styles.content}>
            <AppText variant="title">Вход</AppText>
          </View>
        </MoneyLayer>
      </LayerStack>

      <View style={styles.content}>
        <LayerStack roundedTop roundedBottom>
          {TONES.map((tone) => (
            <MoneyLayer key={tone} tone={tone}>
              <Plate tone={tone} />
            </MoneyLayer>
          ))}
        </LayerStack>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hero: {
    gap: spacing['space-4'],
    paddingHorizontal: spacing['space-20'],
    paddingVertical: spacing['space-24'],
  },
  layer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-12'],
    paddingHorizontal: spacing['space-20'],
    paddingTop: LAYER_TOP,
    paddingBottom: LAYER_BOTTOM,
  },
  sum: {
    gap: SUM_GAP,
    flex: 1,
    minWidth: 0,
  },
  strip: {
    height: STRIP,
  },
  content: {
    gap: spacing['space-12'],
    padding: spacing['space-20'],
  },
  plate: {
    margin: spacing['space-16'],
    padding: spacing['space-12'],
    borderRadius: radius['r-control'],
  },
});

const section: DemoSection = {
  id: 'money-layer',
  title: 'MoneyLayer',
  Component: MoneyLayerDemo,
  layout: 'full',
};
export default section;
