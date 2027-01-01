import type { Profile } from '@/api/auth';
import type { Deposit } from '@/api/deposits';
import type { ProfileSummary } from '@/api/profiles';
import { DepositRow } from '@/components/ui/DepositRow';
import { formatDay, toMinskDate, type ISODate } from '@/lib/dates';

type DepositItemProps = {
  deposit: Deposit;
  me: Profile;
  profiles: readonly ProfileSummary[];
  today: ISODate;
  onPress?: () => void;
};

/** Строка пополнения: кто, когда и сколько. */
export function DepositItem({ deposit, me, profiles, today, onPress }: DepositItemProps) {
  const author = profiles.find(({ id }) => id === deposit.author_id);
  return (
    <DepositRow
      authorName={author?.name ?? ''}
      authorColor={author?.color ?? ''}
      isMe={deposit.author_id === me.id}
      dateLabel={formatDay(toMinskDate(deposit.created_at), today, { capitalize: true })}
      note={deposit.note}
      amountCents={deposit.amount_cents}
      onPress={onPress}
    />
  );
}
