import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useFontScale } from '@/lib/useFontScale';
import { spacing } from '@/theme/layout';

/** Около десяти букв названия: если рядом с суммой им нет места, она уходит на вторую строку. */
const MAIN_MIN = 96;
const ROW_GAP = 2;

type WrapRowProps = {
  /** Тексты слева, занимают всё свободное место. */
  children: ReactNode;
  /** Сумма или значение справа, видно целиком. */
  end?: ReactNode;
  endMax?: '50%' | '100%';
  /** При крупном шрифте end занимает всю вторую строку: для суммы, которая сама подбирает размер. */
  endWhole?: boolean;
};

/** Тексты и сумма в одной строке, а при крупном шрифте сумма под ними. Стоит в ряду со значками. */
export function WrapRow({ children, end, endMax = '100%', endWhole = false }: WrapRowProps) {
  const scale = useFontScale();
  return (
    <View style={styles.row}>
      <View style={[styles.main, scale > 1 && { flexBasis: MAIN_MIN * scale }]}>
        {children}
      </View>
      {end ? (
        <View style={[styles.end, { maxWidth: endMax }, endWhole && scale > 1 && styles.whole]}>
          {end}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing['space-12'],
    rowGap: ROW_GAP,
    minWidth: 0,
  },
  main: {
    flex: 1,
    minWidth: 0,
    gap: ROW_GAP,
  },
  end: {
    flexShrink: 0,
    marginLeft: 'auto',
  },
  whole: {
    flexBasis: '100%',
  },
});
