import { formatMoney, spokenMoney } from '@/lib/money';

import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { MoneyRow } from './MoneyRow';

const MIN_HEIGHT = 60;
const CARET_SIZE = 18;

type DepositRowProps = {
  authorName: string;
  authorColor: string;
  /** Вместо имени «Вы». */
  isMe: boolean;
  dateLabel: string;
  note?: string;
  amountCents: number;
  onPress?: () => void;
};

export function DepositRow({
  authorName,
  authorColor,
  isMe,
  dateLabel,
  note,
  amountCents,
  onPress,
}: DepositRowProps) {
  const name = isMe ? 'Вы' : authorName;
  const subtitle = [dateLabel, note?.trim()].filter(Boolean).join(', ');

  return (
    <MoneyRow
      leading={<Avatar name={authorName} color={authorColor} size={40} />}
      title={name}
      subtitle={subtitle}
      amount={formatMoney(amountCents)}
      trailing={onPress ? <Icon name="caret-right" size={CARET_SIZE} color="ink-3" /> : null}
      spoken={[name, subtitle, spokenMoney(amountCents)].filter(Boolean).join(', ')}
      minHeight={MIN_HEIGHT}
      onPress={onPress}
    />
  );
}
