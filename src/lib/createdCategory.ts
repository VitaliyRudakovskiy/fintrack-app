import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

import type { TransactionType } from '@/api/categories';

type CreatedCategory = { id: number; type: TransactionType };

// Параметры маршрута назад не передаются, поэтому прежний экран узнаёт о категории отсюда.
let created: CreatedCategory | null = null;

export function publishCreatedCategory({ id, type }: CreatedCategory): void {
  created = { id, type };
}

export function clearCreatedCategory(): void {
  created = null;
}

/**
 * Один раз отдаёт категорию, созданную на экране поверх этого, когда он снова открыт.
 * Созданную раньше, чем появился сам экран, не отдаёт: её выбрали бы без ведома человека.
 */
export function useCreatedCategory(onCreated: (category: CreatedCategory) => void): void {
  const latest = useRef(onCreated);
  useEffect(() => {
    latest.current = onCreated;
  });

  const opened = useRef(false);
  useFocusEffect(
    useCallback(() => {
      const category = opened.current ? created : null;
      opened.current = true;
      created = null;
      if (category) latest.current(category);
    }, []),
  );
}
