/**
 * Planilha do Excel (.xlsx) com várias abas, sem dependência: alguns XML num ZIP sem compressão.
 * Texto vai como texto, então um nome que alguém digitou nunca é lido como fórmula.
 */
import { downloadFile } from './download';

/** As cores da marca (docs/brand/css-tokens.css), no formato ARGB do Excel. */
const COLORS = {
  charcoal: 'FF11151B',
  violet: 'FF6A42E0',
  muted: 'FF667085',
  line: 'FFE4E6EB',
  stripe: 'FFF7F7F9',
  tint: 'FFEFEAFD',
  onDark: 'FFC9CDD6',
  white: 'FFFFFFFF',
};

const KINDS = ['text', 'integer', 'money', 'whole', 'rate', 'date'] as const;
type Kind = (typeof KINDS)[number];
/** Linha comum, linha alternada e linha de destaque (total). */
const TONES = ['plain', 'stripe', 'strong'] as const;
type Tone = (typeof TONES)[number];
/** Estilos de faixa e cabeçalho, antes dos estilos de dados em `cellXfs`. */
const FIXED = { none: 0, title: 1, subtitle: 2, head: 3, headRight: 4, section: 5, empty: 6 };
const styleOf = (kind: Kind, tone: Tone) =>
  Object.keys(FIXED).length + TONES.indexOf(tone) * KINDS.length + KINDS.indexOf(kind);

export type Cell =
  | string
  | number
  | null
  /** Decimal exato em texto ("12.34"), gravado como número. */
  | { readonly value: string; readonly style: 'money' | 'whole' | 'rate' | 'date' };

export type Row =
  | readonly Cell[]
  /** Título de um bloco de linhas. */
  | { readonly section: string }
  /** Total ou número principal, em destaque. */
  | { readonly strong: readonly Cell[] };

export interface Sheet {
  readonly name: string;
  readonly title: string;
  readonly subtitle: string;
  /** Sem cabeçalho, a aba é um resumo, sem filtro. */
  readonly header?: readonly string[];
  readonly rows: readonly Row[];
  /** O que dizer quando não há linhas. */
  readonly empty?: string;
}

const escape = (text: string) =>
  text
    // Caracteres de controle tornam o arquivo ilegível.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const columnName = (index: number): string =>
  `${index >= 26 ? columnName(Math.floor(index / 26) - 1) : ''}${String.fromCharCode(65 + (index % 26))}`;

const kindOf = (cell: Cell): Kind =>
  typeof cell === 'number'
    ? 'integer'
    : cell !== null && typeof cell === 'object'
      ? cell.style
      : 'text';

function cellXml(cell: Cell, at: string, style: number): string {
  // Uma célula vazia ainda leva o estilo, para a faixa da linha não ter buracos.
  if (cell === null || cell === '') return `<c r="${at}" s="${style}"/>`;
  if (typeof cell === 'string') {
    return `<c r="${at}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escape(cell)}</t></is></c>`;
  }
  const value = typeof cell === 'number' ? String(cell) : cell.value;
  return `<c r="${at}" s="${style}"><v>${escape(value)}</v></c>`;
}

const cellsOf = (row: Row): readonly Cell[] =>
  'section' in row ? [] : 'strong' in row ? row.strong : row;

const length = (cell: Cell | undefined): number =>
  typeof cell === 'string'
    ? cell.length
    : typeof cell === 'object' && cell
      ? cell.value.length + 4
      : 0;

function sheetXml({ title, subtitle, header, rows, empty }: Sheet): string {
  const count = Math.max(2, header?.length ?? 0, ...rows.map((row) => cellsOf(row).length));
  const columns = Array.from({ length: count }, (_, column) => column);
  const width = (column: number) =>
    Math.min(
      44,
      Math.max(
        header ? 14 : column === 0 ? 40 : 24,
        length(header?.[column]) + 5,
        ...rows.map((row) => length(cellsOf(row)[column]) + 3),
      ),
    );

  const lines: string[] = [];
  const merges: string[] = [];
  const add = (height: number, cells: readonly Cell[], style: (column: number) => number) => {
    const number = lines.length + 1;
    const xml = columns.map((column) =>
      cellXml(cells[column] ?? null, `${columnName(column)}${number}`, style(column)),
    );
    lines.push(`<row r="${number}" ht="${height}" customHeight="1">${xml.join('')}</row>`);
  };
  /** Uma linha de um texto só, na largura toda da tabela. */
  const banner = (height: number, text: string, style: number) => {
    add(height, [text], () => style);
    merges.push(`A${lines.length}:${columnName(count - 1)}${lines.length}`);
  };

  banner(34, title, FIXED.title);
  banner(22, subtitle, FIXED.subtitle);
  add(10, [], () => FIXED.none);
  if (header) {
    // O título da coluna se alinha como o que vem embaixo dele.
    const sample = cellsOf(rows[0] ?? []);
    add(24, header, (column) =>
      kindOf(sample[column] ?? null) === 'text' ? FIXED.head : FIXED.headRight,
    );
  }
  const data = rows.filter((row) => !('strong' in row)).length;
  if (data === 0 && empty) banner(24, empty, FIXED.empty);
  let stripe = false;
  for (const row of rows) {
    if ('section' in row) {
      banner(28, row.section, FIXED.section);
      stripe = false;
      continue;
    }
    const tone: Tone = 'strong' in row ? 'strong' : stripe ? 'stripe' : 'plain';
    stripe = !stripe;
    const cells = cellsOf(row);
    add(20, cells, (column) => styleOf(kindOf(cells[column] ?? null), tone));
  }

  const filter =
    header && data > 0 ? `<autoFilter ref="A4:${columnName(count - 1)}${4 + data}"/>` : '';
  const frozen = header
    ? '<pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/>'
    : '';
  const cols = columns.map(
    (column) =>
      `<col min="${column + 1}" max="${column + 1}" width="${width(column)}" customWidth="1"/>`,
  );
  // A ordem dos elementos é fixa no formato: fora dela, o Excel recusa o arquivo.
  return `<worksheet xmlns="${MAIN}"><sheetPr><tabColor rgb="${COLORS.violet}"/><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0">${frozen}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="20"/><cols>${cols.join('')}</cols><sheetData>${lines.join('')}</sheetData>${filter}<mergeCells count="${merges.length}">${merges.map((ref) => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELATIONS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

const font = (size: number, color: string, bold = false) =>
  `<font>${bold ? '<b/>' : ''}<sz val="${size}"/><color rgb="${color}"/><name val="Calibri"/></font>`;
const fill = (color: string) =>
  `<fill><patternFill patternType="solid"><fgColor rgb="${color}"/></patternFill></fill>`;
const list = (tag: string, items: readonly string[]) =>
  `<${tag} count="${items.length}">${items.join('')}</${tag}>`;

const FONTS = [
  font(11, COLORS.charcoal),
  font(11, COLORS.charcoal, true),
  font(18, COLORS.white, true),
  font(10, COLORS.onDark),
  font(11, COLORS.white, true),
  font(12, COLORS.violet, true),
  font(11, COLORS.muted),
];
const FILLS = [
  '<fill><patternFill patternType="none"/></fill>',
  '<fill><patternFill patternType="gray125"/></fill>',
  fill(COLORS.charcoal),
  fill(COLORS.violet),
  fill(COLORS.stripe),
  fill(COLORS.tint),
];
const BORDERS = [
  '<border/>',
  `<border><bottom style="thin"><color rgb="${COLORS.line}"/></bottom></border>`,
  `<border><top style="medium"><color rgb="${COLORS.violet}"/></top></border>`,
];

const xf = (
  format: number,
  [fontId, fillId, borderId]: readonly [number, number, number],
  horizontal: 'left' | 'right' | 'center',
) =>
  `<xf numFmtId="${format}" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${horizontal}" vertical="center" indent="${horizontal === 'center' ? 0 : 1}"/></xf>`;

// O formato 3 é o do Excel; 14 é a data no padrão do aparelho. Valor negativo sai em vermelho.
const NUMBER: Record<Kind, number> = {
  text: 0,
  integer: 3,
  money: 164,
  whole: 3,
  rate: 165,
  date: 14,
};
const LOOK: Record<Tone, [number, number, number]> = {
  plain: [0, 0, 1],
  stripe: [0, 4, 1],
  strong: [1, 5, 2],
};

const CELL_XFS = [
  // Na ordem de FIXED.
  xf(0, [0, 0, 0], 'left'),
  xf(0, [2, 2, 0], 'left'),
  xf(0, [3, 2, 0], 'left'),
  xf(0, [4, 3, 0], 'left'),
  xf(0, [4, 3, 0], 'right'),
  xf(0, [5, 0, 1], 'left'),
  xf(0, [6, 0, 1], 'left'),
  // Na ordem de styleOf.
  ...TONES.flatMap((tone) =>
    KINDS.map((kind) =>
      xf(NUMBER[kind], LOOK[tone], kind === 'text' ? 'left' : kind === 'date' ? 'center' : 'right'),
    ),
  ),
];

const styleXml = `<styleSheet xmlns="${MAIN}">${list('numFmts', [
  '<numFmt numFmtId="164" formatCode="#,##0.00;[Red]\\-#,##0.00"/>',
  '<numFmt numFmtId="165" formatCode="0.00##########"/>',
])}${list('fonts', FONTS)}${list('fills', FILLS)}${list('borders', BORDERS)}<cellStyleXfs count="1"><xf/></cellStyleXfs>${list('cellXfs', CELL_XFS)}</styleSheet>`;

function parts(sheets: readonly Sheet[]): [string, string][] {
  const each = (line: (sheet: Sheet, number: number) => string) =>
    sheets.map((sheet, index) => line(sheet, index + 1)).join('');
  return [
    [
      '[Content_Types].xml',
      `<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${TYPE}.styles+xml"/>${each((_, n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="${TYPE}.worksheet+xml"/>`)}</Types>`,
    ],
    [
      '_rels/.rels',
      `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${RELATIONS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      'xl/workbook.xml',
      `<workbook xmlns="${MAIN}" xmlns:r="${RELATIONS}"><sheets>${each((sheet, n) => `<sheet name="${escape(sheet.name)}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets></workbook>`,
    ],
    [
      'xl/_rels/workbook.xml.rels',
      `<Relationships xmlns="${PACKAGE}/relationships">${each((_, n) => `<Relationship Id="rId${n}" Type="${RELATIONS}/worksheet" Target="worksheets/sheet${n}.xml"/>`)}<Relationship Id="rId${sheets.length + 1}" Type="${RELATIONS}/styles" Target="styles.xml"/></Relationships>`,
    ],
    ['xl/styles.xml', styleXml],
    ...sheets.map((sheet, index): [string, string] => [
      `xl/worksheets/sheet${index + 1}.xml`,
      sheetXml(sheet),
    ]),
  ];
}

const CRC_TABLE = Array.from({ length: 256 }, (_, byte) => {
  let value = byte;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

const crc32 = (bytes: Uint8Array): number =>
  (bytes.reduce((crc, byte) => CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8), 0xffffffff) ^
    0xffffffff) >>>
  0;

/** Campos de um cabeçalho do ZIP: `[bytes, valor]`, em little-endian. */
function record(fields: readonly (readonly [2 | 4, number])[]): Uint8Array {
  const bytes = new Uint8Array(fields.reduce((sum, [size]) => sum + size, 0));
  const view = new DataView(bytes.buffer);
  let at = 0;
  for (const [size, value] of fields) {
    if (size === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += size;
  }
  return bytes;
}

function zip(files: readonly [string, string][]): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const body: Uint8Array[] = [];
  const index: Uint8Array[] = [];
  let offset = 0;
  const size = (chunks: readonly Uint8Array[]) =>
    chunks.reduce((sum, chunk) => sum + chunk.length, 0);

  for (const [path, content] of files) {
    const name = encoder.encode(path);
    const data = encoder.encode(`<?xml version="1.0" encoding="UTF-8"?>${content}`);
    // Versão, marcas (nomes em UTF-8), sem compressão, data 01/01/1980, CRC e tamanhos.
    const shared = [
      [2, 20],
      [2, 0x0800],
      [2, 0],
      [2, 0],
      [2, 0x21],
      [4, crc32(data)],
      [4, data.length],
      [4, data.length],
      [2, name.length],
      [2, 0],
    ] as const;
    const local = [record([[4, 0x04034b50], ...shared]), name, data];
    index.push(
      record([[4, 0x02014b50], [2, 20], ...shared, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]),
      name,
    );
    body.push(...local);
    offset += size(local);
  }

  const end = record([
    [4, 0x06054b50],
    [2, 0],
    [2, 0],
    [2, files.length],
    [2, files.length],
    [4, size(index)],
    [4, offset],
    [2, 0],
  ]);
  const chunks = [...body, ...index, end];
  const output = new Uint8Array(size(chunks));
  let at = 0;
  for (const chunk of chunks) {
    output.set(chunk, at);
    at += chunk.length;
  }
  return output;
}

export const toXlsx = (sheets: readonly Sheet[]) => zip(parts(sheets));

export function downloadXlsx(name: string, sheets: readonly Sheet[]): void {
  downloadFile(name, 'xlsx', new Blob([toXlsx(sheets)], { type: `${TYPE}.sheet` }));
}
