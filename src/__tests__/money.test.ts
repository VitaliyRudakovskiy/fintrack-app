import {
  applyKey,
  formatMoney,
  parseMoney,
  speakAmounts,
  spokenMoney,
  spokenPercent,
  toAmountText,
  type MoneyKey,
} from '@/lib/money';

const DIGITS: MoneyKey[] = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

test.each([
  [4270, '42,70'],
  [5, '0,05'],
  [128450000, '1284500,00'],
])('toAmountText(%d): %s, и ввод можно продолжить', (cents, text) => {
  expect(toAmountText(cents)).toBe(text);
  expect(parseMoney(text)).toBe(cents);
  expect(applyKey(text, 'backspace')).toBe(text.slice(0, -1));
});

test.each([
  ['1%', '1 процент'],
  ['2%', '2 процента'],
  ['5%', '5 процентов'],
  ['11%', '11 процентов'],
  ['21%', '21 процент'],
  ['33%', '33 процента'],
  ['100%', '100 процентов'],
  ['<1%', 'меньше 1 процента'],
])('spokenPercent(%s): %s', (label, text) => {
  expect(spokenPercent(label)).toBe(text);
});

describe('formatMoney', () => {
  it.each<[cents: number, plain: string, signed: string]>([
    [0, '0,00', '0,00'],
    [-0, '0,00', '0,00'],
    [1, '0,01', '+0,01'],
    [30, '0,30', '+0,30'],
    [4270, '42,70', '+42,70'],
    [100000, '1\u00A0000,00', '+1\u00A0000,00'],
    [128450, '1\u00A0284,50', '+1\u00A0284,50'],
    [100000000, '1\u00A0000\u00A0000,00', '+1\u00A0000\u00A0000,00'],
    [-1, '\u22120,01', '\u22120,01'],
    [-4270, '\u221242,70', '\u221242,70'],
    [-128450, '\u22121\u00A0284,50', '\u22121\u00A0284,50'],
    [
      9007199254740991,
      '90\u00A0071\u00A0992\u00A0547\u00A0409,91',
      '+90\u00A0071\u00A0992\u00A0547\u00A0409,91',
    ],
  ])('%d', (cents, plain, signed) => {
    expect(formatMoney(cents)).toBe(plain);
    expect(formatMoney(cents, { sign: false })).toBe(plain);
    expect(formatMoney(cents, { sign: true })).toBe(signed);
  });
});

describe('applyKey', () => {
  it.each<[text: string, key: MoneyKey, expected: string]>([
    ['', '5', '5'],
    ['', '0', '0'],
    ['0', '0', '0'],
    ['0', '5', '5'],
    ['', ',', '0,'],
    ['0', ',', '0,'],
    ['0,', '0', '0,0'],
    ['0,0', '5', '0,05'],
    ['10', '0', '100'],
    ['12', ',', '12,'],
    ['12,', ',', '12,'],
    ['12,5', ',', '12,5'],
    ['12,5', '0', '12,50'],
    ['12,50', '1', '12,50'],
  ])('цифры и запятая: "%s" и %s дают "%s"', (text, key, expected) => {
    expect(applyKey(text, key)).toBe(expected);
  });

  it.each<[text: string, expected: string]>([
    ['', ''],
    ['0', ''],
    ['7', ''],
    ['0,', '0'],
    ['12,', '12'],
    ['12,5', '12,'],
  ])('стирание: "%s" даёт "%s"', (text, expected) => {
    expect(applyKey(text, 'backspace')).toBe(expected);
  });

  it.each<[text: string, key: MoneyKey, expected: string]>([
    ['12345678', '9', '123456789'],
    ['123456789', '0', '123456789'],
    ['123456789', ',', '123456789,'],
    ['123456789,', '9', '123456789,9'],
    ['123456789,9', '9', '123456789,99'],
    ['123456789', 'backspace', '12345678'],
  ])('предел 9 цифр: "%s" и %s дают "%s"', (text, key, expected) => {
    expect(applyKey(text, key)).toBe(expected);
  });

  it('принимает каждую цифру', () => {
    expect(DIGITS.map((digit) => applyKey('1', digit))).toEqual(DIGITS.map((digit) => `1${digit}`));
  });
});

describe('parseMoney', () => {
  it.each<[text: string, cents: number]>([
    ['', 0],
    ['   ', 0],
    ['0', 0],
    ['0,00', 0],
    ['0,01', 1],
    ['0,1', 10],
    ['0,2', 20],
    ['0,29', 29],
    ['1,15', 115],
    ['12,', 1200],
    [',5', 50],
    ['007', 700],
    ['42.70', 4270],
    ['1\u00A0284,50', 128450],
    ['1 284,50', 128450],
    ['1000000', 100000000],
    ['999999999,99', 99999999999],
  ])('"%s" даёт %d', (text, cents) => {
    expect(parseMoney(text)).toBe(cents);
  });

  it.each([
    ',',
    '.',
    'abc',
    '12a',
    '1,2,3',
    '1.284,50',
    '1,234',
    '1234567890',
    '-5',
    '\u22125',
    '+5',
    '1e3',
  ])('"%s" не сумма', (text) => {
    expect(parseMoney(text)).toBeNull();
  });

  it('складывает 0,1 и 0,2 без ошибки округления', () => {
    const sum = (parseMoney('0,1') ?? NaN) + (parseMoney('0,2') ?? NaN);
    expect(sum).toBe(30);
    expect(formatMoney(sum)).toBe('0,30');
  });

  it('читает обратно всё, что показал formatMoney', () => {
    const samples = [99999, 100000, 128450, 100000000, 99999999999];
    for (let cents = 0; cents <= 10000; cents++) samples.push(cents);
    expect(samples.filter((cents) => parseMoney(formatMoney(cents)) !== cents)).toEqual([]);
  });
});

describe('spokenMoney', () => {
  it.each<[cents: number, phrase: string]>([
    [0, '0 рублей'],
    [1, '1 копейка'],
    [70, '70 копеек'],
    [-70, 'минус 70 копеек'],
    [100, '1 рубль'],
    [-4270, 'минус 42 рубля 70 копеек'],
    [128450, '1284 рубля 50 копеек'],
    [100000000, '1000000 рублей'],
    [11100, '111 рублей'],
    [2201, '22 рубля 1 копейка'],
  ])('%d: %s', (cents, phrase) => {
    expect(spokenMoney(cents)).toBe(phrase);
  });

  it.each<[n: number, rubles: string, kopecks: string]>([
    [1, '1 рубль', '1 копейка'],
    [2, '2 рубля', '2 копейки'],
    [5, '5 рублей', '5 копеек'],
    [11, '11 рублей', '11 копеек'],
    [21, '21 рубль', '21 копейка'],
  ])('окончания для %d', (n, rubles, kopecks) => {
    expect(spokenMoney(n * 100)).toBe(rubles);
    expect(spokenMoney(n)).toBe(kopecks);
  });

  it.each([12, 13, 14, 111, 112])('%d: форма множественного числа, как у 11', (n) => {
    expect(spokenMoney(n * 100)).toBe(`${n} рублей`);
  });
});

describe('speakAmounts', () => {
  it.each<[text: string, spoken: string]>([
    ['42,70', '42 рубля 70 копеек'],
    ['Записано: Продукты, 12,50', 'Записано: Продукты, 12 рублей 50 копеек'],
    ['Внести 9\u00A0999\u00A0999,99\u00A0BYN?', 'Внести 9999999 рублей 99 копеек?'],
    ['Не хватает 0,05', 'Не хватает 5 копеек'],
    ['−52,70', 'минус 52 рубля 70 копеек'],
    ['+1\u00A0000,00', 'плюс 1000 рублей'],
    ['0,00', '0 рублей'],
    [
      'из 100,00\u00A0BYN, осталось 50,00',
      'из 100 рублей, осталось 50 рублей',
    ],
    ['21,00 вернутся на ваш баланс.', '21 рубль вернутся на ваш баланс.'],
  ])('%s', (text, spoken) => {
    expect(speakAmounts(text)).toBe(spoken);
  });

  it.each(['', 'Операция отменена', 'Молоко 3,5%', '5 целей', '1,234', 'Сегодня, 30 декабря 2026'])(
    'без суммы текст прежний: %s',
    (text) => {
      expect(speakAmounts(text)).toBe(text);
    },
  );

  it.each([0, 5, -70, 4270, -128450, 999999999])('совпадает со spokenMoney: %d', (cents) => {
    expect(speakAmounts(formatMoney(cents))).toBe(spokenMoney(cents));
  });
});
