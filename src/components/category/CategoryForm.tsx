import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import type { Category, CategoryInput } from '@/api/categories';
import { ApiError } from '@/api/client';
import { invalidateAfter } from '@/api/invalidate';
import { FormScreen } from '@/components/form/FormScreen';
import { useFormSubmit } from '@/components/form/useFormSubmit';
import { useRestoreFocus } from '@/components/form/useRestoreFocus';
import { AppText } from '@/components/ui/AppText';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { categoryIconNames, Icon } from '@/components/ui/Icon';
import { IconPicker } from '@/components/ui/IconPicker';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { TextField } from '@/components/ui/TextField';
import { categoryColor } from '@/theme/category-color';
import { palettes } from '@/theme/colors';
import { radius, spacing } from '@/theme/layout';
import { useTheme } from '@/theme/ThemeProvider';

const NAME_MAX = 40;
const SAMPLE = 54;
const SAMPLE_GAP = 10;
const TYPES = [
  { value: 'expense', label: 'Расход' },
  { value: 'income', label: 'Доход' },
] as const;
/** Портфель, ноутбук и возврат нужны только доходам. */
const ICONS = { expense: categoryIconNames.slice(0, 18), income: categoryIconNames };

type CategoryFormProps = {
  title: string;
  submitLabel: string;
  initial: CategoryInput;
  failedText: string;
  unknownText: string;
  onSubmit: (input: CategoryInput) => Promise<Category>;
  /** Экран уже можно закрыть. */
  onSaved: (category: Category) => void;
};

/** Тип, название, значок и цвет категории. */
export function CategoryForm({
  title,
  submitLabel,
  initial,
  failedText,
  unknownText,
  onSubmit,
  onSaved,
}: CategoryFormProps) {
  const { scheme } = useTheme();
  const queryClient = useQueryClient();
  const { submit, busy, failure, clearFailure } = useFormSubmit(onSubmit, onSaved);
  const [input, setInput] = useState(initial);
  const nameField = useRef<ComponentRef<typeof TextInput>>(null);
  const { remember } = useRestoreFocus(busy);

  const { name, type, icon, color } = input;
  const unknown = failure?.kind === 'unknown';
  const exists = failure?.error instanceof ApiError && failure.error.code === 'conflict';
  const ready = name.trim() !== '';

  const change = (part: Partial<CategoryInput>) => {
    if (busy) return;
    setInput((previous) => ({ ...previous, ...part }));
    // Занято сочетание названия и типа: значок и цвет этого не исправят.
    if (!exists || 'name' in part || 'type' in part) clearFailure();
  };

  const save = async () => {
    if (!ready) return;
    remember([nameField]);
    const result = await submit({ ...input, name: name.trim() });
    const stale =
      result?.kind === 'unknown' ||
      (result?.error instanceof ApiError && result.error.code === 'conflict');
    // На экране списка человек должен увидеть то, на что указывает ошибка.
    if (stale) void invalidateAfter('category', queryClient);
  };

  return (
    <FormScreen
      title={title}
      busy={busy}
      error={
        failure && {
          message: exists ? 'Такая категория уже есть' : unknown ? unknownText : failedText,
          icon: unknown ? 'wifi-slash' : 'warning-circle',
        }
      }
      submitLabel={submitLabel}
      submitDisabled={!ready}
      onSubmit={() => void save()}
    >
      <View style={styles.type}>
        <SegmentedControl
          options={TYPES}
          value={type}
          onChange={(next) => change({ type: next })}
          disabled={busy}
        />
      </View>
      <View style={styles.name}>
        <View
          aria-hidden
          testID="category-sample"
          style={[
            styles.sample,
            {
              backgroundColor: categoryColor(color ?? palettes.light['cat-other'], scheme),
            },
          ]}
        >
          <Icon name={icon} color="surface" filled />
        </View>
        <View style={styles.field}>
          <TextField
            ref={nameField}
            label="Название"
            value={name}
            onChangeText={(text) => change({ name: text })}
            maxLength={NAME_MAX}
            returnKeyType="done"
            onSubmitEditing={() => void save()}
            disabled={busy}
          />
        </View>
      </View>
      <View style={styles.group}>
        <AppText variant="captionStrong" color="ink-2">
          Значок
        </AppText>
        <IconPicker
          icons={ICONS[type]}
          value={icon}
          color={color}
          onChange={(next) => change({ icon: next })}
        />
      </View>
      <View style={styles.group}>
        <AppText variant="captionStrong" color="ink-2">
          Цвет
        </AppText>
        <ColorPicker value={color} onChange={(next) => change({ color: next })} />
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  type: {
    paddingTop: spacing['space-8'],
  },
  name: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: SAMPLE_GAP,
    marginTop: spacing['space-16'],
  },
  sample: {
    alignItems: 'center',
    justifyContent: 'center',
    width: SAMPLE,
    height: SAMPLE,
    borderRadius: radius['r-control'],
  },
  field: {
    flex: 1,
    minWidth: 0,
  },
  group: {
    gap: spacing['space-8'],
    marginTop: spacing['space-16'],
  },
});
