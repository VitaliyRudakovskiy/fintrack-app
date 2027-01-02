type Digit = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';

export type MoneyKey = Digit | ',' | 'backspace';

const NBSP = '\u00A0';
const MINUS = '\u2212';
const MAX_RUBLE_DIGITS = 9;
const MAX_KOPECK_DIGITS = 2;

const AMOUNT = new RegExp(`^(\\d{0,${MAX_RUBLE_DIGITS}})(?:,(\\d{0,${MAX_KOPECK_DIGITS}}))?$`);

export type WordForms = readonly [one: string, few: string, many: string];

const RUBLES: WordForms = ['рубль', 'рубля', 'рублей'];
const KOPECKS: WordForms = ['копейка', 'копейки', 'копеек'];
const PERCENTS: WordForms = ['процент', 'процента', 'процентов'];

function split(cents: number) {
  const abs = Math.abs(cents);
  const kopecks = abs % 100;
  // Сначала вычитание: так деление всегда нацело, без дробной части.
  return { rubles: (abs - kopecks) / 100, kopecks };
}

export function formatMoney(cents: number, { sign = false }: { sign?: boolean } = {}): string {
  const { rubles, kopecks } = split(cents);
  const grouped = String(rubles).replace(/\B(?=(\d{3})+$)/g, NBSP);
  const prefix = cents < 0 ? MINUS : sign && cents > 0 ? '+' : '';
  return `${prefix}${grouped},${String(kopecks).padStart(2, '0')}`;
}

/** Текст поля после нажатия клавиши. Недопустимое нажатие возвращает текст без изменений. */
export function applyKey(text: string, key: MoneyKey): string {
  if (key === 'backspace') return text.slice(0, -1);

  const comma = text.indexOf(',');
  if (key === ',') {
    if (comma !== -1) return text;
    return `${text || '0'},`;
  }
  if (comma !== -1) {
    return text.length - comma > MAX_KOPECK_DIGITS ? text : text + key;
  }
  if (text === '0') return key;
  return text.length >= MAX_RUBLE_DIGITS ? text : text + key;
}

/** Текст поля ввода из копеек, без разделителей тысяч: их поле расставляет само. */
export function toAmountText(cents: number): string {
  const { rubles, kopecks } = split(cents);
  return `${rubles},${String(kopecks).padStart(2, '0')}`;
}

/** Копейки из введённого текста; null, если это не сумма. Пустой ввод равен нулю. */
export function parseMoney(text: string): number | null {
  const compact = text.replace(/\s/g, '').replace(/\./g, ',');
  if (compact === '') return 0;

  const match = AMOUNT.exec(compact);
  if (!match || compact === ',') return null;

  const [, rubles, kopecks = ''] = match;
  return Number(rubles) * 100 + Number(kopecks.padEnd(MAX_KOPECK_DIGITS, '0'));
}

/** «3 цели», «21 рубль» */
export function withWord(count: number, [one, few, many]: WordForms): string {
  const lastTwo = count % 100;
  const last = count % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return `${count} ${many}`;
  if (last === 1) return `${count} ${one}`;
  if (last >= 2 && last <= 4) return `${count} ${few}`;
  return `${count} ${many}`;
}

/** Подпись доли словами: «33%» или «<1%». */
export function spokenPercent(label: string): string {
  return label.startsWith('<')
    ? 'меньше 1 процента'
    : withWord(Number.parseInt(label, 10), PERCENTS);
}

/** Сумма словами для экранного диктора. */
export function spokenMoney(cents: number): string {
  const { rubles, kopecks } = split(cents);
  const parts: string[] = [];
  if (cents < 0) parts.push('минус');
  if (rubles > 0 || kopecks === 0) parts.push(withWord(rubles, RUBLES));
  if (kopecks > 0) parts.push(withWord(kopecks, KOPECKS));
  return parts.join(' ');
}

/** Сумма из formatMoney внутри строки, вместе со знаком и «BYN». */
const AMOUNT_IN_TEXT = /([+\u2212]?)(\d+(?:\u00A0\d{3})*),(\d{2})(?!\d)(?:\u00A0BYN)?/g;

/** Строка для экранного диктора: суммы в ней заменены словами, остальное прежнее. */
export function speakAmounts(text: string): string {
  return text.replace(AMOUNT_IN_TEXT, (_match, sign: string, rubles: string, kopecks: string) => {
    const cents = Number(rubles.replaceAll(NBSP, '')) * 100 + Number(kopecks);
    if (cents === 0) return spokenMoney(0);
    return sign === MINUS ? spokenMoney(-cents) : `${sign ? 'плюс ' : ''}${spokenMoney(cents)}`;
  });
}
