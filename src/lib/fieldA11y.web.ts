import type { FieldDescription } from './fieldA11y';

export function fieldProps({ label, hint, error, messageId }: FieldDescription): object {
  return {
    'aria-label': label,
    ...(error || hint ? { 'aria-describedby': messageId } : undefined),
    ...(error ? { 'aria-invalid': true } : undefined),
  };
}
