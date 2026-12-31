export type FieldDescription = {
  label: string;
  hint?: string;
  error?: string;
  /** id текста ошибки или подсказки под полем. */
  messageId: string;
};

/** Описания у поля в приложении нет, поэтому ошибка или подсказка входит в имя. */
export function fieldProps({ label, hint, error }: FieldDescription): object {
  const message = error || hint;
  return { 'aria-label': message ? `${label}, ${message}` : label };
}
