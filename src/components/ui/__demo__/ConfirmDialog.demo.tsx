import { useState, type ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { spacing } from '@/theme/layout';

import type { DemoSection } from './types';

const REQUEST_MS = 1500;

type Texts = Pick<
  ComponentProps<typeof ConfirmDialog>,
  'title' | 'message' | 'confirmLabel' | 'confirmVariant' | 'cancelLabel'
>;

const REMOVE: Texts = {
  title: 'Удалить операцию Максима?',
  message: 'Кафе, 18,40. Деньги вернутся на баланс Максима. Восстановить операцию нельзя.',
  confirmLabel: 'Удалить операцию',
  confirmVariant: 'danger',
  cancelLabel: 'Оставить',
};

const OPENING: Texts = {
  title: 'Внести 1\u00A0500,00 BYN?',
  message: 'Проверьте сумму. Отменить или исправить остаток потом нельзя.',
  confirmLabel: 'Внести 1\u00A0500,00',
  confirmVariant: 'primary',
  cancelLabel: 'Изменить сумму',
};

const CLOSE_GOAL: Texts = {
  title: 'Закрыть цель «Ноутбук»?',
  message:
    '1\u00A0240,00 спишутся как потраченные. В отчёт сумма не попадёт.\n\nНе записывайте покупку ещё и расходом: деньги спишутся дважды. Открыть цель снова нельзя.',
  confirmLabel: 'Закрыть цель',
  confirmVariant: 'danger',
  cancelLabel: 'Оставить открытой',
};

const LONG: Texts = {
  ...CLOSE_GOAL,
  message: Array.from({ length: 6 }, () => CLOSE_GOAL.message).join('\n\n'),
};

type Case = Texts & { name: string; fails?: boolean };

const CASES: readonly Case[] = [
  { name: 'Удаление', ...REMOVE },
  { name: 'Начальный остаток', ...OPENING },
  { name: 'Закрытие цели', ...CLOSE_GOAL },
  { name: 'Ошибка', ...REMOVE, fails: true },
  { name: 'Длинный текст', ...LONG },
  { name: 'Длинный текст с ошибкой', ...LONG, fails: true },
];

function ConfirmDialogDemo() {
  const [open, setOpen] = useState<Case | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [calls, setCalls] = useState(0);

  const confirm = () => {
    setCalls((count) => count + 1);
    setLoading(true);
    setError(null);
    setTimeout(() => {
      setLoading(false);
      if (open?.fails) setError('Не удалось удалить. Попробуйте ещё раз.');
      else setOpen(null);
    }, REQUEST_MS);
  };

  const show = (next: Case) => {
    setError(null);
    setOpen(next);
  };

  const { name: _name, fails: _fails, ...texts } = open ?? CASES[0];

  return (
    <View style={styles.list}>
      {CASES.map((item) => (
        <Button
          key={item.name}
          title={item.name}
          size="small"
          variant="soft"
          onPress={() => show(item)}
        />
      ))}
      <AppText variant="body">{`Выполнено раз: ${calls}`}</AppText>
      <ConfirmDialog
        {...texts}
        visible={open !== null}
        loading={loading}
        error={error}
        onConfirm={confirm}
        onCancel={() => setOpen(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing['space-12'],
  },
});

const section: DemoSection = {
  id: 'confirm-dialog',
  title: 'ConfirmDialog',
  Component: ConfirmDialogDemo,
};
export default section;
