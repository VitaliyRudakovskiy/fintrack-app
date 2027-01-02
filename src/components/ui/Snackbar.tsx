import { useFocusEffect } from 'expo-router';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { blockedProps } from '@/lib/a11y';
import { spokenTextProps } from '@/lib/spokenText';
import { opacity, radius, spacing, touchTarget } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';
import { dragAreaStyle } from './gestureStyle';
import { Icon } from './Icon';
import { showTime, useHold } from './snackbarTiming';
import { usePan } from './usePan';

const MIN_HEIGHT = 54;
const MAX_WIDTH = 480;
const GAP = 10;
const ICON_SIZE = 22;
// Вместе с областью действия 44 даёт высоту 54.
const PADDING_VERTICAL = 5;
/** На сколько сообщение сдвинуто вниз, пока появляется. */
const RISE = 16;

const EASING = Easing.bezier(0.23, 1, 0.32, 1);
const APPEAR = { duration: 200, easing: EASING };
const LEAVE = { duration: 150, easing: EASING };
const RETURN = { duration: 300, dampingRatio: 1 };

const DRAG_START = 4;
const SWIPE_DISTANCE = 40;
/** Без меню до края экрана меньше 40: вниз сообщение смахивают быстрым движением. */
const SWIPE_VELOCITY = 0.3;

const TONES = {
  success: { icon: 'check-circle', color: 'snack-action' },
  error: { icon: 'warning-circle', color: 'on-snack' },
} as const;

type SnackbarOptions = {
  message: string;
  tone: keyof typeof TONES;
  /** Кнопка появляется, если заданы и подпись, и onAction. */
  actionLabel?: string;
  /** Пока промис не завершён, сообщение не исчезает; после отказа действие снова доступно. */
  onAction?: () => void | Promise<unknown>;
};

type Shown = { id: number; options: SnackbarOptions; leaving: boolean };

type SnackbarApi = {
  show: (options: SnackbarOptions) => void;
  hide: () => void;
  /** Возвращает отмену. */
  addOffset: (height: number) => () => void;
};

const SnackbarContext = createContext<SnackbarApi | null>(null);

let lastId = 0;

/** Стоит над навигацией, поэтому сообщение переживает смену экрана. */
export function SnackbarProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [offsets, setOffsets] = useState<readonly { height: number }[]>([]);

  const api = useMemo<SnackbarApi>(
    () => ({
      show: (options) => {
        lastId += 1;
        setShown({ id: lastId, options, leaving: false });
      },
      hide: () => setShown((current) => current && { ...current, leaving: true }),
      addOffset: (height) => {
        const offset = { height };
        setOffsets((all) => [...all, offset]);
        return () => setOffsets((all) => all.filter((item) => item !== offset));
      },
    }),
    [],
  );

  // Итог старого сообщения не должен трогать новое.
  const leave = useCallback(
    (id: number) =>
      setShown((current) => (current?.id === id ? { ...current, leaving: true } : current)),
    [],
  );
  const remove = useCallback(
    (id: number) => setShown((current) => (current?.id === id ? null : current)),
    [],
  );

  return (
    <SnackbarContext value={api}>
      {children}
      {/* Смонтирован всегда: появление самой области программы озвучивания не объявляют. */}
      <View role="status" aria-live="polite" style={styles.layer}>
        {shown ? (
          <Message
            key={shown.id}
            {...shown}
            menuHeight={offsets.at(-1)?.height}
            leave={leave}
            remove={remove}
          />
        ) : null}
      </View>
    </SnackbarContext>
  );
}

function useSnackbarApi(): SnackbarApi {
  const api = use(SnackbarContext);
  if (!api) {
    throw new Error('useSnackbar вызван вне SnackbarProvider');
  }
  return api;
}

/** Сообщение одно: новое заменяет прежнее. Поверх открытого Modal его не видно. */
export function useSnackbar(): Pick<SnackbarApi, 'show' | 'hide'> {
  return useSnackbarApi();
}

/** Пока экран в фокусе, сообщение стоит над нижним меню этой высоты (вместе с вырезом). */
export function useSnackbarOffset(height: number): void {
  const { addOffset } = useSnackbarApi();
  useFocusEffect(useCallback(() => addOffset(height), [addOffset, height]));
}

type MessageProps = Shown & {
  menuHeight: number | undefined;
  leave: (id: number) => void;
  remove: (id: number) => void;
};

function Message({ id, options, leaving, menuHeight, leave, remove }: MessageProps) {
  const { message, tone, actionLabel, onAction } = options;
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { held, holdProps } = useHold();
  const [running, setRunning] = useState(false);
  // Второе нажатие может прийти раньше перерисовки.
  const pressed = useRef(false);

  const progress = useSharedValue(reduced ? 1 : 0);
  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);

  useEffect(() => {
    if (!leaving) {
      progress.set(withTiming(1, APPEAR));
      return;
    }
    progress.set(
      withTiming(0, LEAVE, (finished) => {
        'worklet';
        if (finished) scheduleOnRN(remove, id);
      }),
    );
  }, [leaving, progress, remove, id]);

  useEffect(() => {
    if (leaving || running || held) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active = true;
    showTime().then((ms) => {
      if (active) timer = setTimeout(() => leave(id), ms);
    });
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [leaving, running, held, leave, id]);

  const { panHandlers, wasDragged } = usePan({
    shouldStart: ({ dx, dy }) =>
      !running && !leaving && (Math.abs(dx) > DRAG_START || dy > DRAG_START),
    onMove: ({ dx, dy }) => {
      dragX.set(dx);
      dragY.set(Math.max(0, dy));
    },
    onEnd: (gesture) => {
      if (gesture) {
        const { dx, dy, vx, vy } = gesture;
        const far = Math.abs(dx) > SWIPE_DISTANCE || dy > SWIPE_DISTANCE;
        const fast = Math.abs(vx) > SWIPE_VELOCITY || vy > SWIPE_VELOCITY;
        if (far || fast) {
          leave(id);
          return;
        }
      }
      dragX.set(withSpring(0, RETURN));
      dragY.set(withSpring(0, RETURN));
    },
  });

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [
      { translateX: dragX.get() },
      { translateY: dragY.get() + (1 - progress.get()) * RISE },
    ],
  }));

  const act = () => {
    if (pressed.current || leaving || wasDragged()) return;
    const result = onAction?.();
    pressed.current = true;
    if (!result) {
      leave(id);
      return;
    }
    setRunning(true);
    result.then(
      () => leave(id),
      () => {
        pressed.current = false;
        setRunning(false);
      },
    );
  };

  const { icon, color } = TONES[tone];

  return (
    <Animated.View
      testID="snackbar"
      {...panHandlers}
      {...holdProps}
      style={[
        styles.message,
        {
          marginBottom: (menuHeight ?? insets.bottom) + spacing['space-12'],
          backgroundColor: colors.snack,
          pointerEvents: leaving ? 'none' : 'auto',
        },
        dragAreaStyle,
        animatedStyle,
      ]}
    >
      <Icon name={icon} size={ICON_SIZE} color={color} filled />
      <View style={styles.text}>
        <AppText {...spokenTextProps(message)} variant="label" color="on-snack">
          {message}
        </AppText>
      </View>
      {actionLabel && onAction ? (
        // Не disabled: у неактивной кнопки пропал бы фокус, пока действие выполняется.
        <Pressable
          accessibilityRole="button"
          aria-label={actionLabel}
          aria-busy={running}
          {...blockedProps(running)}
          onPress={act}
          style={({ pressed: touched }) => [
            styles.action,
            touched && !running && styles.pressed,
          ]}
        >
          {/* Подпись остаётся в разметке и держит ширину. */}
          <View style={running && styles.hidden}>
            <AppText variant="labelStrong" color="snack-action" align="right">
              {actionLabel}
            </AppText>
          </View>
          {running ? (
            <View aria-hidden style={[StyleSheet.absoluteFill, styles.indicator]}>
              <ActivityIndicator color={colors['snack-action']} />
            </View>
          ) : null}
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    paddingHorizontal: spacing['space-16'],
    pointerEvents: 'box-none',
  },
  message: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GAP,
    width: '100%',
    maxWidth: MAX_WIDTH,
    minHeight: MIN_HEIGHT,
    paddingHorizontal: spacing['space-16'],
    paddingVertical: PADDING_VERTICAL,
    borderRadius: radius['r-button'],
  },
  text: {
    flex: 1,
    paddingVertical: spacing['space-4'],
  },
  action: {
    flexShrink: 0,
    minWidth: touchTarget,
    maxWidth: '50%',
    minHeight: touchTarget,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  pressed: {
    opacity: opacity.pressed,
  },
  hidden: {
    opacity: 0,
  },
  indicator: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
