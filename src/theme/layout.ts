export const spacing = {
  'space-4': 4,
  'space-8': 8,
  'space-12': 12,
  'space-16': 16,
  'space-20': 20,
  'space-24': 24,
  'space-32': 32,
} as const;

export const radius = {
  'r-control': 14,
  'r-button': 16,
  'r-tile': 18,
  'r-sheet': 28,
} as const;

/** Наименьшая сторона области нажатия. */
export const touchTarget = 44;

export const opacity = {
  pressed: 0.7,
  disabled: 0.4,
} as const;
