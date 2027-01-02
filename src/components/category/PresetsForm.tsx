import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Category } from '@/api/categories';
import { invalidateAfter } from '@/api/invalidate';
import { queryKeys } from '@/api/keys';
import { FormScreen } from '@/components/form/FormScreen';
import { useLeaveWhen } from '@/components/form/useLeaveWhen';
import { useBlockClose } from '@/components/operation/useBlockClose';
import { AppText } from '@/components/ui/AppText';
import { goBackOrHome } from '@/lib/navigation';
import { spacing } from '@/theme/layout';

import { PresetCard } from './PresetCard';
import {
  createLabel,
  createPresets,
  PICKED_AT_START,
  presetKey,
  PRESETS,
  type Preset,
} from './presets';

const GAP = spacing['space-8'];
const SECTIONS = [
  { type: 'expense', title: 'Расходы' },
  { type: 'income', title: 'Доходы' },
] as const;

type PresetsFormProps = { title: string; categories: readonly Category[] };

/** Выбор готовых категорий. Те, что уже есть, отмечены и второй раз не создаются. */
export function PresetsForm({ title, categories }: PresetsFormProps) {
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(PICKED_AT_START));
  /** Создана или уже была: список на экране об этом ещё не знает. */
  const [ready, setReady] = useState<ReadonlySet<string>>(new Set());
  const [status, setStatus] = useState<'idle' | 'sending' | 'failed' | 'done'>('idle');
  // Второе нажатие может прийти раньше перерисовки.
  const running = useRef(false);

  const busy = status === 'sending' || status === 'done';
  useBlockClose(status === 'sending');
  useLeaveWhen(status === 'done', goBackOrHome);

  const existing = new Set([...categories.map(presetKey), ...ready]);
  const requested = PRESETS.filter((preset) => {
    const key = presetKey(preset);
    return picked.has(key) && !existing.has(key);
  });

  const toggle = (key: string) => {
    setStatus('idle');
    setPicked((previous) => {
      const next = new Set(previous);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  };

  const create = async () => {
    if (running.current) return;
    running.current = true;
    setStatus('sending');
    const failed = await createPresets(requested, (preset: Preset, category) => {
      setReady((previous) => new Set(previous).add(presetKey(preset)));
      if (!category) return;
      queryClient.setQueryData<Category[]>(
        queryKeys.categories,
        (list) => list && [...list.filter(({ id }) => id !== category.id), category],
      );
    });
    running.current = false;
    // Сеанс закончился: вместо экрана будет вход.
    if (!failed) {
      setStatus('idle');
      return;
    }
    void invalidateAfter('category', queryClient);
    setStatus(failed.length > 0 ? 'failed' : 'done');
  };

  const failed = status === 'failed';
  return (
    <FormScreen
      title={title}
      busy={busy}
      error={failed ? { message: 'Не удалось создать категории' } : null}
      submitLabel={failed ? 'Повторить' : createLabel(requested.length)}
      submitDisabled={requested.length === 0}
      onSubmit={() => void create()}
    >
      <View style={styles.intro}>
        <AppText variant="title" accessibilityRole="header">
          Отметьте, что пригодится
        </AppText>
        <AppText variant="bodyText" color="ink-2">
          Мы создадим отмеченные категории. Потом их можно изменить и добавить свои.
        </AppText>
      </View>
      {SECTIONS.map((section) => (
        <View key={section.type} style={styles.section}>
          <AppText variant="headline" accessibilityRole="header">
            {section.title}
          </AppText>
          <View style={styles.grid}>
            {PRESETS.filter(({ type }) => type === section.type).map((preset) => {
              const key = presetKey(preset);
              const exists = existing.has(key);
              return (
                <View key={key} style={styles.cell}>
                  <PresetCard
                    preset={preset}
                    status={exists || picked.has(key) ? 'on' : 'off'}
                    disabled={exists || busy}
                    onPress={() => toggle(key)}
                  />
                </View>
              );
            })}
          </View>
        </View>
      ))}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  intro: {
    gap: spacing['space-8'],
    paddingTop: spacing['space-8'],
  },
  section: {
    gap: GAP,
    marginTop: spacing['space-16'],
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: GAP,
    marginHorizontal: -GAP / 2,
  },
  cell: {
    width: '50%',
    paddingHorizontal: GAP / 2,
  },
});
