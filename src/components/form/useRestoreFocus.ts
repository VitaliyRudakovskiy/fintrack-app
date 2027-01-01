import { useEffect, useRef, type ComponentRef, type RefObject } from 'react';
import type { TextInput } from 'react-native';

type Field = RefObject<ComponentRef<typeof TextInput> | null>;

/** Неактивное поле теряет фокус: возвращает его туда, где он был, когда ввод снова доступен. */
export function useRestoreFocus(locked: boolean) {
  const target = useRef<Field | null>(null);

  useEffect(() => {
    if (locked) return;
    target.current?.current?.focus();
    target.current = null;
  }, [locked]);

  return {
    /** Вызывать до блокировки: после неё поля в фокусе уже нет. */
    remember: (fields: readonly Field[]) => {
      target.current = fields.find(({ current }) => current?.isFocused()) ?? null;
    },
    /** Вместо поля, где фокус был. */
    moveTo: (field: Field) => {
      target.current = field;
    },
  };
}
