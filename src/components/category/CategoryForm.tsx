import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import type { Category, CategoryInput } from '@/api/categories';
import { invalidateAfter } from '@/api/invalidate';
import { FormScreen } from '@/components/form/FormScreen';
import { useFormSubmit } from '@/components/form/useFormSubmit';
import { UnsavedDialog } from '@/components/form/UnsavedDialog';
import { useLeaveWhen } from '@/components/form/useLeaveWhen';
import { useRestoreFocus } from '@/components/form/useRestoreFocus';
import { useUnsavedChanges } from '@/components/form/useUnsavedChanges';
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

import { isConflict, TypeLockedError } from './saveCategory';

const NAME_MAX = 40;
const SAMPLE = 54;
const SAMPLE_GAP = 10;
const TYPES = [
  { value: 'expense', label: 'Расход' },
  { value: 'income', label: 'Доход' },
] as const;
/** Портфель, ноутбук и возврат нужны только доходам. */
const ICONS = { expense: categoryIconNames.slice(0, 18), income: categoryIconNames };

const sameColor = (a: string | null, b: string | null) => a?.toUpperCase() === b?.toUpperCase();
const sameCategory = (a: CategoryInput, b: CategoryInput) =>
  a.name.trim() === b.name.trim() &&
  a.type === b.type &&
  a.icon === b.icon &&
  sameColor(a.color, b.color);

type CategoryFormProps = {
  title: string;
  submitLabel: string;
  /** Без изменений отправлять нечего. */
  initial: CategoryInput;
  failedText: string;
  unknownText: string;
  /** Тип сменить нельзя: переключателя нет, действует прежний. */
  typeLocked?: boolean;
  /** Под цветом. */
  afterFields?: (busy: boolean) => ReactNode;
  /** Категории больше нет: когда экран можно закрыть, вызывается onGone. */
  gone?: boolean;
  onGone?: () => void;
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
  typeLocked = false,
  afterFields,
  gone = false,
  onGone,
  onSubmit,
  onSaved,
}: CategoryFormProps) {
  const { scheme } = useTheme();
  const queryClient = useQueryClient();
  const form = useFormSubmit(onSubmit, onSaved);
  const { submit, busy, failure, clearFailure } = form;
  const [entered, setInput] = useState(initial);
  const input = typeLocked ? { ...entered, type: initial.type } : entered;
  const nameField = useRef<ComponentRef<typeof TextInput>>(null);
  const { remember } = useRestoreFocus(busy);

  const { name, type, icon, color } = input;
  const unknown = failure?.kind === 'unknown';
  const exists = isConflict(failure?.error);
  /** Ответа на прошлую отправку не было: какие значения сейчас на сервере, неизвестно. */
  const [unsure, setUnsure] = useState(false);
  const changed = !sameCategory(input, initial);
  const unsaved = useUnsavedChanges({
    changed,
    sending: form.sending,
    released: form.saved || gone,
  });
  useLeaveWhen(gone && !busy, () => onGone?.());
  const ready = name.trim() !== '' && (unsure || changed);
  const icons =
    initial.icon && !ICONS[type].includes(initial.icon)
      ? [initial.icon, ...ICONS[type]]
      : ICONS[type];

  const change = (part: Partial<CategoryInput>) => {
    if (busy) return;
    setInput((previous) => ({ ...previous, ...part }));
    // Занято сочетание названия и типа: значок и цвет этого не исправят.
    if (!exists || 'name' in part || 'type' in part) clearFailure();
  };

  const save = async () => {
    if (!ready) return;
    remember([nameField]);
    const result = await submit({ name: name.trim(), type, icon, color });
    if (result?.error instanceof TypeLockedError) {
      setInput((previous) => ({ ...previous, type: initial.type }));
    }
    if (result?.kind === 'unknown') setUnsure(true);
    // На экране списка человек должен увидеть то, на что указывает ошибка.
    if (result?.kind === 'unknown' || isConflict(result?.error))
      void invalidateAfter('category', queryClient);
  };

  const message = exists
    ? 'Такая категория уже есть'
    : failure?.error instanceof TypeLockedError
      ? 'Тип сменить нельзя: по категории были операции'
      : unknown
        ? unknownText
        : failedText;

  return (
    <FormScreen
      title={title}
      busy={busy}
      error={
        // Об удалённой скажет сообщение над списком.
        failure && !gone ? { message, icon: unknown ? 'wifi-slash' : 'warning-circle' } : null
      }
      submitLabel={submitLabel}
      submitDisabled={!ready}
      onSubmit={() => void save()}
    >
      {typeLocked ? null : (
        <View style={styles.type}>
          <SegmentedControl
            options={TYPES}
            value={type}
            onChange={(next) => change({ type: next })}
            disabled={busy}
          />
        </View>
      )}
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
          icons={icons}
          value={icon}
          color={color}
          onChange={(next) => change({ icon: next })}
        />
      </View>
      <View style={styles.group}>
        <AppText variant="captionStrong" color="ink-2">
          Цвет
        </AppText>
        <ColorPicker
          value={color}
          initial={initial.color}
          onChange={(next) => change({ color: next })}
        />
      </View>
      {afterFields?.(busy)}
      <UnsavedDialog {...unsaved} />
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
