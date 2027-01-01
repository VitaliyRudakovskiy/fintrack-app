import { useState } from 'react';

import { useSession } from '@/api/session';

/** Вопрос при закрытии формы, пока исход операции неизвестен. */
export function useUnsureClose() {
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const { status } = useSession();

  const ask = () => {
    setFailed(false);
    // «Назад» браузера доходит и сюда, поверх открытого окна: тогда оно закрывается.
    setAsking(!asking);
  };

  return {
    asking,
    /** Операция не забыта, список не открыт. */
    failed,
    ask,
    dismiss: () => setAsking(false),
    // Сеанс закончился: вместо формы будет вход.
    onUnsureClose: status === 'signedIn' ? ask : undefined,
    /** leave: как в useMoneyForm. */
    openList: async (leave: () => Promise<boolean | null>) => {
      setFailed(false);
      if ((await leave()) === false) setFailed(true);
    },
  };
}
