/**
 * Planilha do Excel (.xlsx) com várias abas, sem dependência: alguns XML num ZIP sem compressão.
 * Texto vai como texto, então um nome que alguém digitou nunca é lido como fórmula.
 */
import type { OrganizationDto } from '@ordely/contracts';
import { downloadFile } from './download';
import { storeBadge } from './store-badge';

/** O roxo do app sobre papel branco (DESIGN §2, "Planilhas e papel"), no formato ARGB do Excel. */
const COLORS = {
  ink: 'FF19191C',
  muted: 'FF5E5A6B',
  band: 'FF1E1638',
  onBand: 'FFC9BEF5',
  accent: 'FF6A3FE0',
  accentText: 'FF4519B0',
  danger: 'FFA51D16',
  line: 'FFE6E1F5',
  stripe: 'FFFAF8FE',
  tint: 'FFEFEAFD',
  white: 'FFFFFFFF',
} as const;
type Color = keyof typeof COLORS;

export type Cell =
  | string
  | number
  | null
  /** Decimal exato em texto ("12.34"), gravado como número. */
  | {
      readonly value: string;
      readonly style: 'money' | 'whole' | 'rate' | 'date' | 'percent';
      /** Símbolo da moeda, quando o título da coluna não a diz. */
      readonly symbol?: string;
      /** Dinheiro que entra em roxo; resultado negativo em vermelho. */
      readonly color?: 'accentText' | 'danger';
    };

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
  /** Os números principais, em cartões no alto. Só no resumo: três no máximo. */
  readonly figures?: readonly { readonly label: string; readonly value: Cell }[];
  /** Sem cabeçalho, a aba é um resumo: o nome à esquerda e o valor à direita, sem filtro. */
  readonly header?: readonly string[];
  readonly rows: readonly Row[];
  /** Colunas com uma barra proporcional ao valor, dentro da célula. */
  readonly bars?: readonly number[];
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

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELATIONS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const DRAWING = 'http://schemas.openxmlformats.org/drawingml/2006';
const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

interface Style {
  readonly size?: number;
  readonly bold?: boolean;
  readonly color?: Color;
  readonly fill?: Color;
  /** Lado, espessura e cor da linha. */
  readonly border?: readonly ['top' | 'bottom' | 'right', 'thin' | 'medium' | 'thick', Color];
  readonly format?: string;
  readonly align?: 'left' | 'center' | 'right';
  readonly vertical?: 'top' | 'center' | 'bottom';
  readonly indent?: number;
}

/** Os estilos usados no arquivo: cada combinação é gravada uma vez, e a célula leva o número dela. */
function styleBook() {
  const unique = (first: readonly string[]) => {
    const items = [...first];
    return {
      items,
      add(xml: string) {
        const found = items.indexOf(xml);
        return found >= 0 ? found : items.push(xml) - 1;
      },
    };
  };
  const font = ({ size = 11, bold, color = 'ink' }: Style) =>
    `<font>${bold ? '<b/>' : ''}<sz val="${size}"/><color rgb="${COLORS[color]}"/><name val="Calibri"/><family val="2"/></font>`;
  const fonts = unique([font({})]);
  // Os dois primeiros fundos são fixos no formato.
  const fills = unique([
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
  ]);
  const borders = unique(['<border><left/><right/><top/><bottom/><diagonal/></border>']);
  const formats = unique([]);
  const styles = unique(['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>']);

  const id = (style: Style): number => {
    const { align = 'left', vertical = 'center', indent = align === 'center' ? 0 : 1 } = style;
    const fill = style.fill
      ? fills.add(
          `<fill><patternFill patternType="solid"><fgColor rgb="${COLORS[style.fill]}"/></patternFill></fill>`,
        )
      : 0;
    const side = (name: string) =>
      style.border?.[0] === name
        ? `<${name} style="${style.border[1]}"><color rgb="${COLORS[style.border[2]]}"/></${name}>`
        : `<${name}/>`;
    const border = borders.add(
      `<border><left/>${side('right')}${side('top')}${side('bottom')}<diagonal/></border>`,
    );
    // Os formatos próprios começam no 164.
    const format = style.format ? 164 + formats.add(escape(style.format)) : 0;
    return styles.add(
      `<xf numFmtId="${format}" fontId="${fonts.add(font(style))}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${align}" vertical="${vertical}" indent="${indent}"/></xf>`,
    );
  };
  const list = (tag: string, items: readonly string[]) =>
    items.length === 0 ? '' : `<${tag} count="${items.length}">${items.join('')}</${tag}>`;
  const xml = () =>
    `<styleSheet xmlns="${MAIN}">${list(
      'numFmts',
      formats.items.map((code, n) => `<numFmt numFmtId="${164 + n}" formatCode="${code}"/>`),
    )}${list('fonts', fonts.items)}${list('fills', fills.items)}${list('borders', borders.items)}<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>${list('cellXfs', styles.items)}</styleSheet>`;
  return { id, xml };
}
type StyleBook = ReturnType<typeof styleBook>;

/** Como cada tipo de valor se alinha e se escreve. */
function valueStyle(cell: Cell): Style {
  if (cell === null || typeof cell === 'string') return {};
  if (typeof cell === 'number') return { align: 'right', format: '#,##0' };
  const symbol = cell.symbol ? `"${cell.symbol}" ` : '';
  const formats = {
    money: `${symbol}#,##0.00;-${symbol}#,##0.00`,
    whole: `${symbol}#,##0;-${symbol}#,##0`,
    rate: '0.00##########',
    date: 'dd/mm/yyyy',
    percent: '0%',
  };
  return {
    align: cell.style === 'date' ? 'left' : 'right',
    format: formats[cell.style],
    ...(cell.color ? { color: cell.color } : {}),
  };
}

const columnName = (index: number): string =>
  `${index >= 26 ? columnName(Math.floor(index / 26) - 1) : ''}${String.fromCharCode(65 + (index % 26))}`;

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

/** Quantos caracteres o valor ocupa, com os separadores de milhar. */
const length = (cell: Cell | undefined): number => {
  if (cell === null || cell === undefined) return 0;
  if (typeof cell === 'string') return cell.length;
  if (typeof cell === 'number') return String(cell).length + 1;
  if (cell.style === 'date') return 10;
  return cell.value.length + 4 + (cell.symbol ? cell.symbol.length + 1 : 0);
};

/** Colunas do resumo, do tamanho de um cartão cada. */
const SUMMARY_COLUMNS = 3;
/** Largura mínima da tabela, para o título e a linha de baixo caberem na faixa. */
const MIN_WIDTH = 96;
/** Altura da linha do título, em pontos. */
const BAND_TITLE = 36;
/** A linha do cabeçalho da tabela: o que fica acima dela, mais ela, não rola. */
const HEADER_ROW = 4;

function widths(sheet: Sheet): number[] {
  const { header, rows } = sheet;
  const count = columnCount(sheet);
  if (!header) return Array.from({ length: count }, () => MIN_WIDTH / count);
  const natural = Array.from({ length: count }, (_, column) =>
    Math.min(
      46,
      Math.max(
        11,
        // O botão do filtro ocupa um canto do título.
        length(header[column]) + 5,
        ...rows.map((row) => length(cellsOf(row)[column]) + 3),
      ),
    ),
  );
  const missing = MIN_WIDTH - natural.reduce((sum, width) => sum + width, 0);
  return natural.map((width) => width + Math.max(0, missing) / count);
}

const columnCount = ({ header, rows }: Sheet) =>
  header ? Math.max(header.length, ...rows.map((row) => cellsOf(row).length)) : SUMMARY_COLUMNS;

function sheetXml(sheet: Sheet, styles: StyleBook, badge: boolean): string {
  const { title, subtitle, figures = [], header, rows, bars = [], empty } = sheet;
  const count = columnCount(sheet);
  const columns = Array.from({ length: count }, (_, column) => column);
  const lastColumn = columnName(count - 1);

  const lines: string[] = [];
  const merges: string[] = [];
  const add = (height: number, cells: readonly Cell[], style: (column: number) => Style) => {
    const number = lines.length + 1;
    const xml = columns.map((column) =>
      cellXml(cells[column] ?? null, `${columnName(column)}${number}`, styles.id(style(column))),
    );
    lines.push(`<row r="${number}" ht="${height}" customHeight="1">${xml.join('')}</row>`);
  };
  /** Uma linha de um texto só, na largura toda da tabela. */
  const banner = (height: number, text: string, style: Style) => {
    add(height, [text], () => style);
    merges.push(`A${lines.length}:${lastColumn}${lines.length}`);
  };

  // A faixa: o título e a linha de baixo, com a marca da loja na outra ponta.
  const band = { fill: 'band' } as const;
  banner(BAND_TITLE, title, { ...band, size: 18, bold: true, color: 'white', vertical: 'bottom' });
  banner(26, subtitle, { ...band, size: 10, color: 'onBand', vertical: 'top' });
  add(12, [], () => ({}));

  if (figures.length > 0) {
    const card = { fill: 'tint', border: ['right', 'thick', 'white'] } as const;
    add(
      24,
      figures.map((figure) => figure.label),
      () => ({ ...card, size: 10, color: 'muted', vertical: 'bottom' }),
    );
    add(
      34,
      figures.map((figure) => figure.value),
      (column) => ({
        color: 'accentText',
        ...valueStyle(figures[column]?.value ?? null),
        ...card,
        size: 18,
        bold: true,
        align: 'left',
        vertical: 'top',
      }),
    );
  }
  if (header) {
    // O título da coluna se alinha como o que vem embaixo dele.
    const alignOf = (column: number) => {
      const sample = rows.map((row) => cellsOf(row)[column] ?? null).find((cell) => cell !== null);
      return valueStyle(sample ?? null).align ?? 'left';
    };
    add(28, header, (column) => ({
      fill: 'accent',
      color: 'white',
      bold: true,
      align: alignOf(column),
    }));
  }

  const data = rows.filter((row) => !('strong' in row)).length;
  if (data === 0 && empty) {
    banner(34, empty, { color: 'muted', border: ['bottom', 'thin', 'line'] });
  }
  let stripe = false;
  for (const row of rows) {
    if ('section' in row) {
      banner(36, row.section, {
        size: 12,
        bold: true,
        color: 'accentText',
        vertical: 'bottom',
        border: ['bottom', 'thin', 'accent'],
      });
      stripe = false;
      continue;
    }
    const strong = 'strong' in row;
    const given = cellsOf(row);
    // No resumo, o valor vai para a ponta direita.
    const cells = header
      ? given
      : columns.map((column) =>
          column === 0 ? given[0]! : column === count - 1 ? (given[1] ?? null) : null,
        );
    const look: Style = strong
      ? { bold: true, fill: 'tint', border: ['top', 'medium', 'accent'] }
      : { ...(stripe ? { fill: 'stripe' } : {}), border: ['bottom', 'thin', 'line'] };
    stripe = !stripe;
    add(strong ? 26 : 22, cells, (column) => ({ ...valueStyle(cells[column] ?? null), ...look }));
  }

  const lastData = HEADER_ROW + data;
  const filter =
    header && data > 0 ? `<autoFilter ref="A${HEADER_ROW}:${lastColumn}${lastData}"/>` : '';
  const frozen = header
    ? `<pane ySplit="${HEADER_ROW}" topLeftCell="A${HEADER_ROW + 1}" activePane="bottomLeft" state="frozen"/>`
    : '';
  const cols = widths(sheet).map(
    (width, column) =>
      `<col min="${column + 1}" max="${column + 1}" width="${width}" customWidth="1"/>`,
  );
  const barRules = (data > 0 ? bars : []).map((column, index) => {
    const name = columnName(column);
    return `<conditionalFormatting sqref="${name}${HEADER_ROW + 1}:${name}${lastData}"><cfRule type="dataBar" priority="${index + 1}"><dataBar><cfvo type="num" val="0"/><cfvo type="max"/><color rgb="FFC9B8FB"/></dataBar></cfRule></conditionalFormatting>`;
  });
  // A ordem dos elementos é fixa no formato: fora dela, o Excel recusa o arquivo.
  return `<worksheet xmlns="${MAIN}" xmlns:r="${RELATIONS}"><sheetPr><tabColor rgb="${COLORS.accent}"/><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0">${frozen}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="22"/><cols>${cols.join('')}</cols><sheetData>${lines.join('')}</sheetData>${filter}<mergeCells count="${merges.length}">${merges.map((ref) => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells>${barRules.join('')}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.2" footer="0.3"/><pageSetup paperSize="9" orientation="${header && count > 5 ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;L&amp;9&amp;A&amp;R&amp;9Página &amp;P de &amp;N</oddFooter></headerFooter>${badge ? '<drawing r:id="rId1"/>' : ''}</worksheet>`;
}

const PIXEL = 9525;
const POINT = 12700;
const BADGE_SIZE = 52 * PIXEL;

/**
 * A marca da loja na ponta direita da faixa. O Excel e o Google usam a posição pelas células; a
 * prévia do Mac e do iPhone, a posição absoluta da imagem: as duas dizem o mesmo lugar.
 */
function drawingXml(sheet: Sheet): string {
  const all = widths(sheet);
  // Um caractere da fonte padrão ocupa cerca de 7 px.
  const before = all.slice(0, -1).reduce((sum, width) => sum + Math.round(width * 7) * PIXEL, 0);
  const left = Math.max(0, Math.round(all.at(-1)! * 7) * PIXEL - BADGE_SIZE - 12 * PIXEL);
  return `<xdr:wsDr xmlns:xdr="${DRAWING}/spreadsheetDrawing" xmlns:a="${DRAWING}/main"><xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>${all.length - 1}</xdr:col><xdr:colOff>${left}</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>${15 * PIXEL}</xdr:rowOff></xdr:from><xdr:to><xdr:col>${all.length - 1}</xdr:col><xdr:colOff>${left + BADGE_SIZE}</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>${15 * PIXEL + BADGE_SIZE - BAND_TITLE * POINT}</xdr:rowOff></xdr:to><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="1" name="Marca" descr="Marca da loja"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip xmlns:r="${RELATIONS}" r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="${before + left}" y="${15 * PIXEL}"/><a:ext cx="${BADGE_SIZE}" cy="${BADGE_SIZE}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:twoCellAnchor></xdr:wsDr>`;
}

type File = readonly [path: string, content: string | Uint8Array];

function parts(sheets: readonly Sheet[], badge: Uint8Array | null): File[] {
  const each = (line: (sheet: Sheet, number: number) => string) =>
    sheets.map((sheet, index) => line(sheet, index + 1)).join('');
  const relations = (items: string) =>
    `<Relationships xmlns="${PACKAGE}/relationships">${items}</Relationships>`;
  const relation = (id: number, type: string, target: string) =>
    `<Relationship Id="rId${id}" Type="${RELATIONS}/${type}" Target="${target}"/>`;
  const styles = styleBook();
  const worksheets = sheets.map((sheet, index): File => [
    `xl/worksheets/sheet${index + 1}.xml`,
    sheetXml(sheet, styles, badge !== null),
  ]);
  // No papel, o cabeçalho da tabela se repete em cada página.
  const titles = sheets.flatMap((sheet, index) =>
    sheet.header
      ? [
          `<definedName name="_xlnm.Print_Titles" localSheetId="${index}">'${escape(sheet.name.replaceAll("'", "''"))}'!$${HEADER_ROW}:$${HEADER_ROW}</definedName>`,
        ]
      : [],
  );
  return [
    [
      '[Content_Types].xml',
      `<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${TYPE}.styles+xml"/>${each((_, n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="${TYPE}.worksheet+xml"/>${badge ? `<Override PartName="/xl/drawings/drawing${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>` : ''}`)}</Types>`,
    ],
    ['_rels/.rels', relations(relation(1, 'officeDocument', 'xl/workbook.xml'))],
    [
      'xl/workbook.xml',
      `<workbook xmlns="${MAIN}" xmlns:r="${RELATIONS}"><sheets>${each((sheet, n) => `<sheet name="${escape(sheet.name)}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets>${titles.length > 0 ? `<definedNames>${titles.join('')}</definedNames>` : ''}</workbook>`,
    ],
    [
      'xl/_rels/workbook.xml.rels',
      relations(
        each((_, n) => relation(n, 'worksheet', `worksheets/sheet${n}.xml`)) +
          relation(sheets.length + 1, 'styles', 'styles.xml'),
      ),
    ],
    // Depois das abas, que registram os estilos que usam.
    ['xl/styles.xml', styles.xml()],
    ...worksheets,
    ...(badge
      ? [
          ['xl/media/badge.png', badge] as const,
          ...sheets.flatMap((sheet, index): File[] => [
            [
              `xl/worksheets/_rels/sheet${index + 1}.xml.rels`,
              relations(relation(1, 'drawing', `../drawings/drawing${index + 1}.xml`)),
            ],
            [`xl/drawings/drawing${index + 1}.xml`, drawingXml(sheet)],
            [
              `xl/drawings/_rels/drawing${index + 1}.xml.rels`,
              relations(relation(1, 'image', '../media/badge.png')),
            ],
          ]),
        ]
      : []),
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

function zip(files: readonly File[]): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const body: Uint8Array[] = [];
  const index: Uint8Array[] = [];
  let offset = 0;
  const size = (chunks: readonly Uint8Array[]) =>
    chunks.reduce((sum, chunk) => sum + chunk.length, 0);

  for (const [path, content] of files) {
    const name = encoder.encode(path);
    const data =
      typeof content === 'string'
        ? encoder.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${content}`)
        : content;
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

/** `badge` é a marca da loja em PNG quadrado, no canto da faixa de cada aba. */
export const toXlsx = (sheets: readonly Sheet[], badge: Uint8Array | null = null) =>
  zip(parts(sheets, badge));

/** Baixa a planilha com o nome e a marca da loja, e o dia em que saiu. */
export async function downloadXlsx(
  name: string,
  sheets: readonly Sheet[],
  store: Pick<OrganizationDto, 'name' | 'logoVersion'>,
): Promise<void> {
  const badge = await storeBadge(store);
  const today = new Date().toLocaleDateString('pt-BR');
  const signed = sheets.map((sheet) => ({
    ...sheet,
    subtitle: `${store.name}  ·  ${sheet.subtitle}  ·  Gerado em ${today}`,
  }));
  downloadFile(name, 'xlsx', new Blob([toXlsx(signed, badge)], { type: `${TYPE}.sheet` }));
}
