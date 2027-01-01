import { Children, createContext, isValidElement, use, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ColorName } from '@/theme/colors';
import { opacity, radius } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

const RADIUS = radius['r-sheet'];
/** Нахлёст не меньше скругления: тогда в углах видно только предыдущий слой. */
const OVERLAP = RADIUS;

type LayerColors = {
  background: ColorName;
  text: ColorName;
  textSecondary: ColorName;
  plate: ColorName;
  line?: ColorName;
};

const TONES = {
  personal: {
    background: 'personal',
    text: 'on-personal',
    textSecondary: 'on-personal-2',
    plate: 'personal-tint',
  },
  savings: {
    background: 'savings',
    text: 'on-savings',
    textSecondary: 'on-savings-2',
    plate: 'savings-tint',
  },
  goal: {
    background: 'goal',
    text: 'on-goal',
    textSecondary: 'on-goal-2',
    plate: 'goal-tint',
    line: 'goal-line',
  },
  surface: { background: 'surface', text: 'ink', textSecondary: 'ink-2', plate: 'surface-2' },
  surface2: { background: 'surface-2', text: 'ink', textSecondary: 'ink-2', plate: 'surface' },
} as const satisfies Record<string, LayerColors>;

export type LayerTone = keyof typeof TONES;

/** Имена цветов для содержимого слоя. */
export function useLayerColors(tone: LayerTone): LayerColors {
  return TONES[tone];
}

type Place = {
  overlap: boolean;
  /** Запас снизу, на который ляжет следующий слой. */
  covered: boolean;
  roundedTop: boolean;
  roundedBottom: boolean;
  fill: boolean;
};

const PlaceContext = createContext<Place | null>(null);

type MoneyLayerProps = {
  tone: LayerTone;
  /** Лечь на предыдущий слой. Внутри LayerStack это решает он. */
  overlap?: boolean;
  /** Слой целиком становится кнопкой: других кнопок внутри быть не должно. */
  onPress?: () => void;
  accessibilityLabel?: string;
  children?: ReactNode;
};

/** Цветной слой. Внутренних полей нет: их задаёт содержимое. */
export function MoneyLayer({
  tone,
  overlap = false,
  onPress,
  accessibilityLabel,
  children,
}: MoneyLayerProps) {
  const { colors } = useTheme();
  const place = use(PlaceContext) ?? {
    overlap,
    covered: false,
    roundedTop: true,
    roundedBottom: false,
    fill: false,
  };

  const style = [
    { backgroundColor: colors[TONES[tone].background] },
    place.roundedTop && styles.roundedTop,
    place.roundedBottom && styles.roundedBottom,
    place.overlap && styles.overlap,
    place.covered && styles.covered,
    place.fill && styles.fill,
  ];
  // Место в стопке относится только к самому слою, а не к слоям внутри него.
  const content = <PlaceContext value={null}>{children}</PlaceContext>;

  if (!onPress) return <View style={style}>{content}</View>;

  return (
    <Pressable
      accessibilityRole="button"
      aria-label={accessibilityLabel}
      onPress={onPress}
      style={[style, styles.button]}
    >
      {/* Бледнеет только содержимое: сквозь фон был бы виден соседний слой. */}
      {({ pressed }) => <View style={pressed && styles.pressed}>{content}</View>}
    </Pressable>
  );
}

type LayerStackProps = {
  /**
   * Слои или обёртки над ними, без фрагментов: фрагмент считается одним слоем.
   * Обёртка, которая ничего не рисует, тоже считается слоем.
   */
  children: ReactNode;
  /** По умолчанию верх первого слоя прямой: он продолжает цвет статус-бара. */
  roundedTop?: boolean;
  roundedBottom?: boolean;
  /** Занять высоту родителя: растягивается последний слой. */
  fill?: boolean;
};

export function LayerStack({
  children,
  roundedTop = false,
  roundedBottom = false,
  fill = false,
}: LayerStackProps) {
  const layers = Children.toArray(children);

  return (
    <View style={fill && styles.fill}>
      {layers.map((layer, index) => {
        const first = index === 0;
        const last = index === layers.length - 1;
        return (
          <PlaceContext
            key={isValidElement(layer) ? layer.key : index}
            value={{
              overlap: !first,
              covered: !last,
              roundedTop: !first || roundedTop,
              roundedBottom: last && roundedBottom,
              fill: last && fill,
            }}
          >
            {layer}
          </PlaceContext>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  roundedTop: {
    borderTopLeftRadius: RADIUS,
    borderTopRightRadius: RADIUS,
  },
  roundedBottom: {
    borderBottomLeftRadius: RADIUS,
    borderBottomRightRadius: RADIUS,
  },
  overlap: {
    marginTop: -OVERLAP,
  },
  covered: {
    paddingBottom: OVERLAP,
  },
  fill: {
    flexGrow: 1,
  },
  button: {
    // Снаружи обводку фокуса закрыл бы следующий слой.
    outlineOffset: -4,
  },
  pressed: {
    opacity: opacity.pressed,
  },
});
