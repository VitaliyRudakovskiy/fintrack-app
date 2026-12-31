// Типов Node в проекте нет, поэтому нужные функции описаны здесь.
type Bytes = Uint8Array & { readonly buffer: ArrayBufferLike };
const { readFileSync } = jest.requireActual<{ readFileSync: (path: string) => Bytes }>('node:fs');
const { fixTabularDigits } = jest.requireActual<{
  fixTabularDigits: (source: Uint8Array) => Uint8Array;
}>('../../scripts/build-fonts');

const WEIGHTS = ['400Regular', '500Medium', '600SemiBold', '700Bold'];
const DIGITS = [...'0123456789'].map((digit) => digit.charCodeAt(0));

const sourcePath = (weight: string) =>
  `node_modules/@expo-google-fonts/golos-text/${weight}/GolosText_${weight}.ttf`;
const builtPath = (weight: string) => `assets/fonts/GolosText_${weight}.ttf`;

// Свой разбор, а не функции скрипта: иначе ошибка чтения в скрипте прошла бы и здесь.
function parseFont(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (offset: number) => view.getUint16(offset);
  const u32 = (offset: number) => view.getUint32(offset);
  const tag = (offset: number) => String.fromCharCode(...bytes.subarray(offset, offset + 4));

  const tables: Record<string, { offset: number; length: number; checksum: number }> = {};
  for (let i = 0; i < u16(4); i++) {
    const record = 12 + 16 * i;
    tables[tag(record)] = {
      checksum: u32(record + 4),
      offset: u32(record + 8),
      length: u32(record + 12),
    };
  }

  const checksum = (offset: number, length: number) => {
    let sum = 0;
    for (let i = 0; i < length; i++) {
      sum = (sum + bytes[offset + i] * 2 ** (24 - 8 * (i % 4))) % 2 ** 32;
    }
    return sum;
  };

  const advances = Array.from({ length: u16(tables.hhea.offset + 34) }, (_, glyph) =>
    u16(tables.hmtx.offset + 4 * glyph),
  );

  const cmap = tables.cmap.offset;
  const subtable = cmap + u32(cmap + 8);
  const segments = u16(subtable + 6) / 2;
  const glyphOf = (code: number) => {
    for (let i = 0; i < segments; i++) {
      if (code > u16(subtable + 14 + 2 * i)) continue;
      const start = u16(subtable + 16 + 2 * segments + 2 * i);
      if (code < start) return 0;
      const delta = u16(subtable + 16 + 4 * segments + 2 * i);
      const rangeAt = subtable + 16 + 6 * segments + 2 * i;
      if (u16(rangeAt) === 0) return (code + delta) % 65536;
      const glyph = u16(rangeAt + u16(rangeAt) + 2 * (code - start));
      return glyph === 0 ? 0 : (glyph + delta) % 65536;
    }
    return 0;
  };

  const gsub = tables.GSUB.offset;
  const features = gsub + u16(gsub + 6);
  const lookups = gsub + u16(gsub + 8);
  const tnum = new Map<number, number>();
  for (let i = 0; i < u16(features); i++) {
    if (tag(features + 2 + 6 * i) !== 'tnum') continue;
    const feature = features + u16(features + 6 + 6 * i);
    for (let j = 0; j < u16(feature + 2); j++) {
      const lookup = lookups + u16(lookups + 2 + 2 * u16(feature + 4 + 2 * j));
      const single = lookup + u16(lookup + 6);
      // В этом шрифте подстановка tnum одна, замена задана сдвигом номера знака.
      expect([u16(lookup), u16(lookup + 4), u16(single)]).toEqual([1, 1, 1]);
      const coverage = single + u16(single + 2);
      const covered: number[] = [];
      for (let k = 0; k < u16(coverage + 2); k++) {
        if (u16(coverage) === 1) {
          covered.push(u16(coverage + 4 + 2 * k));
        } else {
          const range = coverage + 4 + 6 * k;
          for (let glyph = u16(range); glyph <= u16(range + 2); glyph++) covered.push(glyph);
        }
      }
      covered.forEach((glyph) => tnum.set(glyph, (glyph + u16(single + 4)) % 65536));
    }
  }

  const digits = DIGITS.map(glyphOf);
  const tabular = digits.map((glyph) => tnum.get(glyph) ?? -1);

  // Флаг USE_MY_METRICS первого компонента: с ним ширина берётся не из hmtx.
  const borrowsMetrics = (glyph: number) => {
    const long = u16(tables.head.offset + 50) === 1;
    const loca = tables.loca.offset;
    const at = long ? u32(loca + 4 * glyph) : 2 * u16(loca + 2 * glyph);
    const outline = tables.glyf.offset + at;
    return view.getInt16(outline) < 0 && (u16(outline + 10) & 0x0200) !== 0;
  };

  return { bytes, tables, checksum, advances, digits, tabular, borrowsMetrics };
}

describe.each(WEIGHTS)('Golos Text %s', (weight) => {
  const source = parseFont(readFileSync(sourcePath(weight)));
  const built = () => parseFont(readFileSync(builtPath(weight)));

  test('с tnum все цифры одной ширины', () => {
    const { advances, tabular, borrowsMetrics } = built();
    const widest = Math.max(...source.tabular.map((glyph) => source.advances[glyph]));
    expect(tabular.map((glyph) => advances[glyph])).toEqual(DIGITS.map(() => widest));
    expect(tabular.filter(borrowsMetrics)).toEqual([]);
  });

  test('ширины остальных знаков, включая обычные цифры, как в пакете', () => {
    const font = built();
    expect(font.digits).toEqual(source.digits);
    expect(font.tabular).toEqual(source.tabular);
    expect(font.digits.filter((glyph) => font.tabular.includes(glyph))).toEqual([]);

    const others = ({ advances }: typeof font) =>
      advances.map((width, glyph) => (source.tabular.includes(glyph) ? null : width));
    expect(others(font)).toEqual(others(source));
  });

  test('изменены только ширины и флаги метрик, контрольные суммы сходятся', () => {
    const font = built();
    expect(font.bytes).toHaveLength(source.bytes.length);
    for (const [name, { offset, length, checksum }] of Object.entries(font.tables)) {
      if (name === 'head') continue;
      expect([name, font.checksum(offset, length)]).toEqual([name, checksum]);
      if (name !== 'hmtx' && name !== 'glyf') {
        expect([name, checksum]).toEqual([name, source.tables[name].checksum]);
      }
    }
    expect(font.checksum(0, font.bytes.length)).toBe(0xb1b0afba);
  });

  test('файл в репозитории собран текущим скриптом', () => {
    const rebuilt = fixTabularDigits(source.bytes);
    expect(parseFont(rebuilt).checksum(0, rebuilt.length)).toBe(0xb1b0afba);
    expect(Array.from(rebuilt)).toEqual(Array.from(built().bytes));
  });
});

describe('скрипт отказывается от неожиданного файла', () => {
  const source = readFileSync(sourcePath('400Regular'));

  test('не TrueType', () => {
    const font = Uint8Array.from(source);
    font.set([0x4f, 0x54, 0x54, 0x4f]);
    expect(() => fixTabularDigits(font)).toThrow('TrueType');
  });

  test('повреждённая таблица', () => {
    const font = Uint8Array.from(source);
    font[parseFont(font).tables.hmtx.offset] ^= 1;
    expect(() => fixTabularDigits(font)).toThrow('hmtx');
  });

  test('обрезанный файл', () => {
    expect(() => fixTabularDigits(source.slice(0, 20000))).toThrow();
  });
});
