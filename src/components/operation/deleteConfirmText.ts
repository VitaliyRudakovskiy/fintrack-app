import type { Transaction } from '@/api/transactions';
import { formatMoney } from '@/lib/money';
import { genitiveName } from '@/lib/names';

type Operation = Pick<Transaction, 'amount_cents' | 'type' | 'source'>;

/** Вопрос перед удалением чужой операции. Имя, которое не склоняется, стоит отдельно. */
export function deleteConfirmText(
  { amount_cents, type, source }: Operation,
  author: string,
  categoryName = 'Операция',
): { title: string; message: string } {
  const genitive = genitiveName(author);
  const owner = genitive ?? 'автора';
  const effect =
    source === 'savings_spend'
      ? 'Деньги вернутся в копилку.'
      : type === 'income'
        ? `Деньги спишутся с баланса ${owner}.`
        : `Деньги вернутся на баланс ${owner}.`;

  return genitive
    ? {
        title: `Удалить операцию ${genitive}?`,
        message: `${categoryName}, ${formatMoney(amount_cents)}. ${effect} Восстановить операцию нельзя.`,
      }
    : { title: 'Удалить чужую операцию?', message: `Автор: ${author}. ${effect}` };
}
