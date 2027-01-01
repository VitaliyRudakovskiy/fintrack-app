import { useRef, useState } from 'react';

import { spacing } from '@/theme/layout';

/** regular: два ряда плиток; compact: один ряд и клавиши ниже; scroll: compact с прокруткой. */
export type EntryVariant = 'regular' | 'compact' | 'scroll';

/** Ошибка в две строки с её отступом: появившись, она не должна вызвать прокрутку. */
const ERROR_SPACE = 52 + spacing['space-8'];

type Sizes = { variant?: EntryVariant; area?: number; content?: number };

/** Отдаёт размеры раскладке формы, а от неё получает, сколько места есть и сколько нужно. */
export type EntryLayout = {
  variant: EntryVariant;
  /** false: размер ещё подбирается, показывать форму рано. */
  ready: boolean;
  onArea: (height: number) => void;
  onContent: (height: number) => void;
};

/**
 * Раскладка, которая помещается на экран. Выбирается один раз: панель браузера, клавиатура
 * и ошибка меняют высоту потом, и форма под пальцем не должна перестраиваться.
 */
export function useEntryLayout(): EntryLayout {
  const [variant, setVariant] = useState<EntryVariant>('regular');
  const [ready, setReady] = useState(false);
  const sizes = useRef<Sizes>({});
  const chosen = useRef(false);

  const measure = (size: Pick<Sizes, 'area' | 'content'>) => {
    if (chosen.current) return;
    // Размеры прошлой раскладки к этой не относятся.
    const known = sizes.current.variant === variant ? sizes.current : { variant };
    const { area, content } = (sizes.current = { ...known, ...size });
    // Ноль у area настоящий: на низком экране шапка и клавиатура занимают всё.
    if (area === undefined || !content) return;
    const fits = content + ERROR_SPACE <= area;
    if (!fits && variant === 'regular') {
      setVariant('compact');
      return;
    }
    chosen.current = true;
    if (!fits) setVariant('scroll');
    setReady(true);
  };

  return {
    variant,
    ready,
    onArea: (area) => measure({ area }),
    onContent: (content) => measure({ content }),
  };
}
