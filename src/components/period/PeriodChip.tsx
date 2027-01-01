import { useState } from 'react';

import { Chip } from '@/components/ui/Chip';
import { usePeriod } from '@/lib/period';

import { PeriodSheet } from './PeriodSheet';

/** Период операций и отчёта: выбранное на одном экране действует и на другом. */
export function PeriodChip() {
  const { label } = usePeriod();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Chip selected showCaret label={label} onPress={() => setOpen(true)} />
      <PeriodSheet visible={open} onClose={() => setOpen(false)} />
    </>
  );
}
