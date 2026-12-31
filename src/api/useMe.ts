import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { getMe, type Profile } from './auth';
import { queryKeys } from './keys';
import { useSession } from './session';

/** Свой профиль и баланс. */
export function useMe(): UseQueryResult<Profile> {
  const { status } = useSession();
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: ({ signal }) => getMe(signal),
    enabled: status === 'signedIn',
  });
}
