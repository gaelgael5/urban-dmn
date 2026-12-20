/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Self-contained SVG of ONE decision table, drawn FROM THE MODEL
 * (ticket 884646c9): a host (Ossie-studio's « clichés ») gets the
 * picture of a table through the export standard (globals b86658f8)
 * without opening it on screen and without reading the component's
 * DOM. Like the DRD export, nothing here depends on the display:
 * text is measured off-page (`textWidth`), so an element hidden or
 * never attached gives the same picture.
 *
 * The layout follows the table view (src/table/TableView.tsx and its
 * styles): hit policy in the corner, inputs then outputs then
 * annotations, one numbered row per rule, the allowed values under
 * the headers when there are some, the same header colors. What the
 * screen shows by a tooltip (the hit policy's name) is written under
 * the title, since a picture has no tooltip.
 */

import type { ExportWarning } from './types.ts';
import { asArray, escapeXml, FONT_STACK, num, textWidth, wrap } from '../drd/shapes.ts';
import { hitPolicyBadge, readTable, type TableData } from '../table/table.ts';

export interface TableRenderOptions {
  margin: number;
  background: string;
}

export interface TableRender {
  svg: string;
  /** Drawing size, margin included (SVG user units). */
  width: number;
  height: number;
  counts: { exported: Record<string, number>; skipped: Record<string, number> };
  warnings: ExportWarning[];
  /** Always false: a model without table says so by its warning. */
  empty: boolean;
}

/** A decision that carries a decision table: what can be exported. */
export interface TableEntry { id: string; label: string; decision: any }

/** The decisions carrying a decision table, in model order. */
export function decisionTables(definitions: any): TableEntry[] {
  return asArray(definitions?.drgElement)
    .filter((e: any) => e.__$$element === 'decision'
      && e.expression?.__$$element === 'decisionTable' && e['@_id'])
    .map((d: any) => ({ id: String(d['@_id']),
      label: String(d['@_name'] ?? '') || String(d['@_id']), decision: d }));
}

// mesures alignées sur les styles de la vue table (styles.ts)
const FONT_SIZE = 14;
const SMALL_FONT_SIZE = 12;
const TITLE_FONT_SIZE = 18;
const LINE = 18;
const SMALL_LINE = 16;
const PAD_X = 10;
const PAD_Y = 6;
const MIN_COLUMN = 80;
const NARROW_COLUMN = 32;
/** Beyond this, a cell wraps: a long rule must not make a 3000 px column. */
const MAX_TEXT_WIDTH = 320;
const GAP = 12;

const COLORS = {
  text: '#151515',
  muted: '#6a6e73',
  border: '#d2d2d2',
  surface: '#ffffff',
  input: '#eef4fb',
  output: '#f0f7ee',
  annotation: '#f6f6f6'
};

const font = (size: number, bold = false) =>
  `${ bold ? 'bold ' : '' }${ size }px ${ FONT_STACK }`;

type Section = 'input' | 'output' | 'annotation';

interface Cell { lines: string[]; small?: boolean; bold?: boolean }

/** Lines of a cell's text, wrapped at MAX_TEXT_WIDTH. */
function lines(text: string, f: string): string[] {
  return text === '' ? [ '' ] : wrap(text, MAX_TEXT_WIDTH, f);
}

function textBlock(cellLines: string[], x: number, y: number, size: number,
  lineHeight: number, fill: string, bold = false, anchor = 'start'): string {
  if (cellLines.every((l) => l === '')) {
    return '';
  }
  // première ligne posée sur sa ligne de base : y + hauteur de ligne
  // moins la descente (≈ 0,3 em)
  const baseline = y + lineHeight - Math.round(size * 0.3);
  const spans = cellLines.map((l, i) => `<tspan x="${ num(x) }" `
    + `y="${ num(baseline + i * lineHeight) }">${ escapeXml(l) }</tspan>`).join('');
  return `<text font-family="${ FONT_STACK }" font-size="${ size }"`
    + `${ bold ? ' font-weight="bold"' : '' } fill="${ fill }"`
    + `${ anchor !== 'start' ? ` text-anchor="${ anchor }"` : '' }>${ spans }</text>`;
}

/** Renders the decision table of `entry` as a self-contained SVG. */
export function renderTableSvg(entry: TableEntry, options: TableRenderOptions,
  rasterScale = 1): TableRender {
  const table = readTable(entry.decision) as TableData;
  const name = String(entry.decision['@_name'] ?? '');
  const badge = hitPolicyBadge(table.hitPolicy, table.aggregation);

  const columns: Array<{ section: Section; col: number }> = [
    ...table.inputs.map((_, col) => ({ section: 'input' as const, col })),
    ...table.outputs.map((_, col) => ({ section: 'output' as const, col })),
    ...table.annotations.map((_, col) => ({ section: 'annotation' as const, col }))
  ];
  const headerOf = (section: Section, col: number) => (section === 'input'
    ? table.inputs : section === 'output' ? table.outputs : table.annotations)[col].label;
  const allowedOf = (section: Section, col: number) => (section === 'annotation' ? ''
    : (section === 'input' ? table.inputs : table.outputs)[col].allowed);
  const valueOf = (rule: number, section: Section, col: number) => {
    const r = table.rules[rule];
    return (section === 'input' ? r.inputs : section === 'output' ? r.outputs
      : r.annotations)[col] ?? '';
  };
  const hasAllowed = table.inputs.some((c) => c.allowed)
    || table.outputs.some((c) => c.allowed);

  const regular = font(FONT_SIZE);
  const bold = font(FONT_SIZE, true);
  const small = font(SMALL_FONT_SIZE);

  // les cellules, colonne par colonne : en-tête, valeurs admises, règles
  const header: Cell[] = columns.map(({ section, col }) =>
    ({ lines: lines(headerOf(section, col), bold), bold: true }));
  const allowed: Cell[] = columns.map(({ section, col }) =>
    ({ lines: lines(allowedOf(section, col), small), small: true }));
  const body: Cell[][] = table.rules.map((_, rule) => columns.map(({ section, col }) =>
    ({ lines: lines(valueOf(rule, section, col), regular) })));

  const widthOf = (cell: Cell) => Math.max(0, ...cell.lines.map((l) =>
    textWidth(l, cell.small ? small : cell.bold ? bold : regular)));
  const columnWidths = columns.map((_, i) => Math.ceil(Math.max(MIN_COLUMN,
    widthOf(header[i]) + 2 * PAD_X,
    hasAllowed ? widthOf(allowed[i]) + 2 * PAD_X : 0,
    ...body.map((row) => widthOf(row[i]) + 2 * PAD_X))));
  const numberWidth = Math.ceil(Math.max(NARROW_COLUMN,
    textWidth(badge.letter, bold) + 2 * PAD_X,
    textWidth(String(table.rules.length), regular) + 2 * PAD_X));

  const rowHeight = (cells: Cell[], lineHeight: number) =>
    Math.max(1, ...cells.map((c) => c.lines.length)) * lineHeight + 2 * PAD_Y;
  const headerHeight = rowHeight(header, LINE);
  const allowedHeight = hasAllowed ? rowHeight(allowed, SMALL_LINE) : 0;
  const ruleHeights = body.map((row) => rowHeight(row, LINE));
  const tableWidth = numberWidth + columnWidths.reduce((a, b) => a + b, 0);

  // titre (nom de la décision) et politique, au-dessus de la table
  const titleLines = lines(name, font(TITLE_FONT_SIZE, true));
  const titleHeight = titleLines.length * 24;
  const policyText = 'Politique : ' + badge.label + ' (' + badge.letter + ')';
  const policyY = titleHeight + 4;
  const tableY = policyY + LINE + GAP;

  const parts: string[] = [];
  parts.push(textBlock(titleLines, 0, 0, TITLE_FONT_SIZE, 24, COLORS.text, true));
  parts.push(textBlock([ policyText ], 0, policyY, FONT_SIZE, LINE, COLORS.muted));

  const rect = (x: number, y: number, w: number, h: number, fill: string) =>
    `<rect x="${ num(x) }" y="${ num(y) }" width="${ num(w) }" height="${ num(h) }" `
    + `fill="${ fill }" stroke="${ COLORS.border }" stroke-width="1"/>`;
  const fillOf = (section: Section) => COLORS[section];

  // coin : politique, sur l'en-tête et la ligne des valeurs admises
  let y = tableY;
  parts.push(rect(0, y, numberWidth, headerHeight + allowedHeight, COLORS.surface));
  parts.push(textBlock([ badge.letter ], numberWidth / 2, y + PAD_Y, FONT_SIZE, LINE,
    COLORS.text, true, 'middle'));
  let x = numberWidth;
  columns.forEach(({ section }, i) => {
    parts.push(rect(x, y, columnWidths[i], headerHeight, fillOf(section)));
    parts.push(textBlock(header[i].lines, x + PAD_X, y + PAD_Y, FONT_SIZE, LINE,
      COLORS.text, true));
    x += columnWidths[i];
  });
  y += headerHeight;

  if (hasAllowed) {
    x = numberWidth;
    columns.forEach((_, i) => {
      parts.push(rect(x, y, columnWidths[i], allowedHeight, COLORS.surface));
      parts.push(textBlock(allowed[i].lines, x + PAD_X, y + PAD_Y, SMALL_FONT_SIZE,
        SMALL_LINE, COLORS.muted));
      x += columnWidths[i];
    });
    y += allowedHeight;
  }

  body.forEach((row, rule) => {
    const h = ruleHeights[rule];
    parts.push(rect(0, y, numberWidth, h, COLORS.surface));
    parts.push(textBlock([ String(rule + 1) ], numberWidth / 2, y + PAD_Y, FONT_SIZE, LINE,
      COLORS.text, true, 'middle'));
    x = numberWidth;
    row.forEach((cell, i) => {
      parts.push(rect(x, y, columnWidths[i], h, COLORS.surface));
      parts.push(textBlock(cell.lines, x + PAD_X, y + PAD_Y, FONT_SIZE, LINE, COLORS.text));
      x += columnWidths[i];
    });
    y += h;
  });

  if (table.rules.length === 0) {
    parts.push(textBlock([ 'Aucune règle.' ], 0, y + GAP, FONT_SIZE, LINE, COLORS.muted));
    y += GAP + LINE;
  }

  const titleWidth = Math.max(...titleLines.map((l) =>
    textWidth(l, font(TITLE_FONT_SIZE, true))), textWidth(policyText, regular));
  const margin = options.margin;
  const width = Math.ceil(Math.max(tableWidth, titleWidth) + 2 * margin);
  const height = Math.ceil(y + 2 * margin);
  const vx = -margin;
  const vy = -margin;
  const background = options.background === 'transparent' ? ''
    : `<rect x="${ num(vx) }" y="${ num(vy) }" width="${ width }" height="${ height }" `
      + `fill="${ escapeXml(options.background) }"/>`;

  const svg = '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<svg xmlns="http://www.w3.org/2000/svg" version="1.1" '
    + `width="${ width * rasterScale }" height="${ height * rasterScale }" `
    + `viewBox="${ num(vx) } ${ num(vy) } ${ width } ${ height }">`
    + background + parts.join('') + '</svg>';

  return {
    svg, width, height,
    counts: {
      exported: { rule: table.rules.length, input: table.inputs.length,
        output: table.outputs.length,
        annotation: table.annotations.filter((a) => !a.virtual).length },
      skipped: {}
    },
    warnings: [],
    empty: false
  };
}

/** A valid SVG saying the model has no decision table (standard §1.2). */
export function renderNoTableSvg(options: TableRenderOptions, rasterScale = 1):
TableRender {
  const margin = options.margin;
  const width = 240 + 2 * margin;
  const height = 60 + 2 * margin;
  const background = options.background === 'transparent' ? ''
    : `<rect x="${ -margin }" y="${ -margin }" width="${ width }" height="${ height }" `
      + `fill="${ escapeXml(options.background) }"/>`;
  const svg = '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<svg xmlns="http://www.w3.org/2000/svg" version="1.1" '
    + `width="${ width * rasterScale }" height="${ height * rasterScale }" `
    + `viewBox="${ -margin } ${ -margin } ${ width } ${ height }">`
    + background
    + `<text x="120" y="35" font-family="${ FONT_STACK }" font-size="14" `
    + `fill="${ COLORS.muted }" text-anchor="middle">No decision table</text></svg>`;
  return { svg, width, height,
    counts: { exported: { rule: 0, input: 0, output: 0, annotation: 0 }, skipped: {} },
    // EXPORT_EMPTY dit ici « aucune table », pas « modèle vide »
    warnings: [ { code: 'EXPORT_EMPTY',
      message: 'The model has no decision table: nothing to export.' } ],
    empty: false };
}
