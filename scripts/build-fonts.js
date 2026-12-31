// Собирает assets/fonts из @expo-google-fonts/golos-text. В исходном шрифте цифры,
// которые включает tabular-nums, разной ширины, и суммы в столбце не выравниваются.
// Запуск: npm run fonts
const fs = require('node:fs');
const path = require('node:path');

const WEIGHTS = ['400Regular', '500Medium', '600SemiBold', '700Bold'];
const FONT_CHECKSUM = 0xb1b0afba;

// Флаги составного знака из таблицы glyf.
const ARGS_ARE_WORDS = 0x0001;
const HAS_SCALE = 0x0008;
const MORE_COMPONENTS = 0x0020;
const HAS_XY_SCALE = 0x0040;
const HAS_2X2 = 0x0080;
const USE_MY_METRICS = 0x0200;

function check(condition, message) {
  if (!condition) throw new Error(`Неожиданный формат шрифта: ${message}`);
}

function checksum(font, offset, length) {
  let sum = 0;
  for (let i = 0; i < length; i += 4) {
    let word = 0;
    for (let j = 0; j < 4; j++) word = word * 256 + (i + j < length ? font[offset + i + j] : 0);
    sum = (sum + word) >>> 0;
  }
  return sum;
}

function readTables(font) {
  check(font.readUInt32BE(0) === 0x00010000, 'это не TrueType');
  const tables = {};
  for (let i = 0; i < font.readUInt16BE(4); i++) {
    const record = 12 + 16 * i;
    const tag = font.toString('latin1', record, record + 4);
    const offset = font.readUInt32BE(record + 8);
    const length = font.readUInt32BE(record + 12);
    check(offset % 4 === 0 && offset + length <= font.length, `границы таблицы ${tag}`);
    if (tag !== 'head') {
      const expected = font.readUInt32BE(record + 4);
      check(checksum(font, offset, length) === expected, `контрольная сумма ${tag}`);
    }
    tables[tag] = { record, offset, length };
  }
  for (const tag of ['cmap', 'glyf', 'GSUB', 'head', 'hhea', 'hmtx', 'loca', 'maxp']) {
    check(tables[tag], `нет таблицы ${tag}`);
  }
  // В этих таблицах тоже есть ширины или подпись файла, скрипт их не обновляет.
  for (const tag of ['DSIG', 'HVAR', 'LTSH', 'VDMX', 'fvar', 'hdmx']) {
    check(!tables[tag], `есть таблица ${tag}`);
  }
  return tables;
}

/** Код символа → номер знака по всем подтаблицам cmap. */
function readCmaps(font, cmap) {
  const u16 = (offset) => font.readUInt16BE(offset);
  const maps = [];
  for (let i = 0; i < u16(cmap + 2); i++) {
    const table = cmap + font.readUInt32BE(cmap + 8 + 8 * i);
    check(u16(table) === 4, `cmap формата ${u16(table)}`);
    const size = u16(table + 6);
    const map = new Map();
    for (let segment = 0; segment < size; segment += 2) {
      const end = u16(table + 14 + segment);
      const start = u16(table + 16 + size + segment);
      const delta = u16(table + 16 + 2 * size + segment);
      const rangeAt = table + 16 + 3 * size + segment;
      const range = u16(rangeAt);
      for (let code = start; code <= end && code !== 0xffff; code++) {
        const glyph = range === 0 ? code : u16(rangeAt + range + 2 * (code - start));
        if (range === 0 || glyph !== 0) map.set(code, (glyph + delta) & 0xffff);
      }
    }
    maps.push(map);
  }
  check(maps.length > 0, 'пустая cmap');
  return maps;
}

function readCoverage(font, offset) {
  const u16 = (at) => font.readUInt16BE(at);
  const format = u16(offset);
  check(format === 1 || format === 2, `Coverage формата ${format}`);
  const glyphs = [];
  for (let i = 0; i < u16(offset + 2); i++) {
    if (format === 1) {
      glyphs.push(u16(offset + 4 + 2 * i));
    } else {
      const range = offset + 4 + 6 * i;
      for (let glyph = u16(range); glyph <= u16(range + 2); glyph++) glyphs.push(glyph);
    }
  }
  return glyphs;
}

/** Обычный знак → знак, который подставляет tnum. */
function readTabularForms(font, gsub) {
  const u16 = (offset) => font.readUInt16BE(offset);
  const features = gsub + u16(gsub + 6);
  const lookups = gsub + u16(gsub + 8);

  const indices = new Set();
  for (let i = 0; i < u16(features); i++) {
    const record = features + 2 + 6 * i;
    if (font.toString('latin1', record, record + 4) !== 'tnum') continue;
    const feature = features + u16(record + 4);
    for (let j = 0; j < u16(feature + 2); j++) indices.add(u16(feature + 4 + 2 * j));
  }
  check(indices.size > 0, 'нет tnum');

  const forms = new Map();
  for (const index of indices) {
    const lookup = lookups + u16(lookups + 2 + 2 * index);
    check(u16(lookup) === 1, `tnum с подстановкой типа ${u16(lookup)}`);
    for (let i = 0; i < u16(lookup + 4); i++) {
      const table = lookup + u16(lookup + 6 + 2 * i);
      const format = u16(table);
      check(format === 1 || format === 2, `подстановка формата ${format}`);
      readCoverage(font, table + u16(table + 2)).forEach((glyph, j) => {
        const form = format === 1 ? (glyph + u16(table + 4)) & 0xffff : u16(table + 6 + 2 * j);
        check(!forms.has(glyph) || forms.get(glyph) === form, 'две замены tnum у одного знака');
        forms.set(glyph, form);
      });
    }
  }
  return forms;
}

/** Компоненты составного знака; у простого знака список пуст. */
function readComponents(font, tables, glyph) {
  const loca = tables.loca.offset;
  const long = font.readUInt16BE(tables.head.offset + 50) === 1;
  const position = (index) =>
    long ? font.readUInt32BE(loca + 4 * index) : 2 * font.readUInt16BE(loca + 2 * index);
  if (position(glyph) === position(glyph + 1)) return [];

  let offset = tables.glyf.offset + position(glyph);
  if (font.readInt16BE(offset) >= 0) return [];
  offset += 10;

  const components = [];
  let flags;
  do {
    flags = font.readUInt16BE(offset);
    components.push({ offset, flags, glyph: font.readUInt16BE(offset + 2) });
    offset += 4 + (flags & ARGS_ARE_WORDS ? 4 : 2);
    if (flags & HAS_SCALE) offset += 2;
    else if (flags & HAS_XY_SCALE) offset += 4;
    else if (flags & HAS_2X2) offset += 8;
  } while (flags & MORE_COMPONENTS);
  return components;
}

/** Возвращает копию шрифта, где цифры 0–9 с tnum одной ширины. Остальные знаки не меняются. */
function fixTabularDigits(source) {
  const font = Buffer.from(source);
  const tables = readTables(font);
  const cmaps = readCmaps(font, tables.cmap.offset);
  const forms = readTabularForms(font, tables.GSUB.offset);

  const targets = new Set();
  for (const digit of '0123456789') {
    for (const cmap of cmaps) {
      const glyph = cmap.get(digit.charCodeAt(0));
      check(glyph && forms.has(glyph), `нет замены tnum для цифры ${digit}`);
      targets.add(forms.get(glyph));
    }
  }
  check(targets.size === 10, 'цифрам с tnum соответствует не 10 знаков');
  for (const cmap of cmaps) {
    for (const glyph of cmap.values()) {
      check(!targets.has(glyph), `знак ${glyph} нужен и с tnum, и в обычном тексте`);
    }
  }

  const metricsCount = font.readUInt16BE(tables.hhea.offset + 34);
  const advanceAt = (glyph) => {
    check(glyph < metricsCount, `у знака ${glyph} нет своей ширины в hmtx`);
    return tables.hmtx.offset + 4 * glyph;
  };
  const widest = Math.max(...[...targets].map((glyph) => font.readUInt16BE(advanceAt(glyph))));

  for (let glyph = 0; glyph < font.readUInt16BE(tables.maxp.offset + 4); glyph++) {
    for (const component of readComponents(font, tables, glyph)) {
      if (targets.has(glyph)) {
        // С этим флагом ширина берётся у обычной цифры, а не из hmtx.
        font.writeUInt16BE(component.flags & ~USE_MY_METRICS, component.offset);
      } else {
        check(!targets.has(component.glyph), `знак ${glyph} составлен из цифры с tnum`);
      }
    }
  }
  for (const glyph of targets) font.writeUInt16BE(widest, advanceAt(glyph));

  const { head } = tables;
  font.writeUInt32BE(0, head.offset + 8);
  for (const tag of ['glyf', 'head', 'hmtx']) {
    const { record, offset, length } = tables[tag];
    font.writeUInt32BE(checksum(font, offset, length), record + 4);
  }
  font.writeUInt32BE((FONT_CHECKSUM - checksum(font, 0, font.length)) >>> 0, head.offset + 8);
  return font;
}

function main() {
  const packageDir = path.dirname(require.resolve('@expo-google-fonts/golos-text/package.json'));
  const outputDir = path.join(__dirname, '..', 'assets', 'fonts');

  // Сначала собрать все: при ошибке в одном начертании ни один файл не меняется.
  const fonts = WEIGHTS.map((weight) => {
    const name = `GolosText_${weight}.ttf`;
    return { name, data: fixTabularDigits(fs.readFileSync(path.join(packageDir, weight, name))) };
  });
  fs.mkdirSync(outputDir, { recursive: true });
  for (const { name, data } of fonts) {
    fs.writeFileSync(path.join(outputDir, name), data);
    console.log(`assets/fonts/${name}`);
  }
}

if (require.main === module) main();

module.exports = { fixTabularDigits };
