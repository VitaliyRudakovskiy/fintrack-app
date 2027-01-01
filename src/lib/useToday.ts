import { focusManager } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { today, type ISODate } from './dates';

const CHECK_MS = 60_000;

const currentDate = () => today(new Date());

/** Сегодня по Минску, меняется вместе с календарём, пока экран открыт. */
export function useToday(): ISODate {
  const [date, setDate] = useState(currentDate);
  const check = useCallback(() => setDate(currentDate()), []);

  useFocusEffect(check);

  useEffect(() => {
    const timer = setInterval(check, CHECK_MS);
    // В фоне таймеры замедляются или стоят.
    const unsubscribe = focusManager.subscribe(check);
    return () => {
      clearInterval(timer);
      unsubscribe();
    };
  }, [check]);

  return date;
}
