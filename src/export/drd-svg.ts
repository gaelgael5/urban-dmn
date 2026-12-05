/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Self-contained SVG of the DRD, drawn FROM THE MODEL (DMNDI bounds,
 * waypoints and styles), never from the editor on screen.
 *
 * Why not the embedded editor's own `getDiagramSvg()` (KIE): it
 * reads node sizes measured by reactflow on the displayed canvas.
 * Measured 05/12/2026 on KIE 10.2.0, its SVG carries `width="NaN"`
 * on every node even when the editor is visible, uses
 * `fill="context-fill"` markers (SVG 2, unknown to Inkscape) and
 * `y="calc(…)"` (not SVG 1.1), and it cannot exist at all for an
 * element never put in the page — while the export standard
 * (globals b86658f8, §2) makes that case mandatory. Drawing from the
 * model meets §2 by construction: no layout, no `getBBox`, no
 * editor. `getDiagramSvg()` is kept as is (gallery thumbnail,
 * frozen contract).
 *
 * The shapes, default colors, label positions and edge markers
 * reproduce KIE 10.2.0's own (dmn-editor/dist/diagram/nodes/
 * NodeSvgs.js, NodeStyle.js, edges/Edges.js, svg/DmnDiagramSvg.js):
 * the export must look like the screen. A KIE upgrade that changes
 * its look is to be mirrored here.
 */

import type { ExportWarning } from './types.ts';

const NODE_STROKE_WIDTH = 1.5;
const NODE_OPACITY = 0.9;
/** Containers and notes are nearly transparent in KIE. */
const CONTAINER_OPACITY = 0.1;
const DEFAULT_FONT_SIZE = 16;
const LABEL_PADDING = 10;
const TOP_LEFT_EXTRA_PADDING = 8;
const LINE_HEIGHT = 1.5;
/**
 * Generic family last (standard §5): the SVG must render the same
 * on a machine without Arial, in a browser `<img>` (PNG) included.
 */
const FONT_STACK = 'Arial, Helvetica, sans-serif';
const DASHES: Record<string, string> = { dashed: '8 4', dotted: '2 3' };

export interface DrdRenderOptions {
  margin: number;
  background: string;
  /** Local stroke patterns (`setNodeStyle` traitStyle), by element id. */
  strokeStyles?: ReadonlyMap<string, 'dashed' | 'dotted'>;
}

export interface DrdRender {
  svg: string;
  /** Drawing size, margin included (SVG user units). */
  width: number;
  height: number;
  counts: { exported: Record<string, number>; skipped: Record<string, number> };
  warnings: ExportWarning[];
  empty: boolean;
}

interface Box { x: number; y: number; width: number; height: number }

const asArray = (value: any): any[] =>
  value === undefined || value === null ? []
    : Array.isArray(value) ? value : [ value ];

export function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

const num = (n: number) => String(Math.round(n * 100) / 100);

/**
 * A paint attribute: `#rrggbb` plus a separate opacity, never
 * `rgba()` — SVG 1.1 does not know it, and some readers (word
 * processors) drop the whole color (standard §5: opens alike
 * everywhere).
 */
function paint(attr: 'fill' | 'stroke', color: any, opacity: number,
  fallback: string): string {
  const part = (n: any) =>
    Math.max(0, Math.min(255, Math.round(Number(n ?? 0) || 0)))
      .toString(16).padStart(2, '0');
  const hex = color && color['@_red'] !== undefined
    ? '#' + part(color['@_red']) + part(color['@_green']) + part(color['@_blue'])
    : fallback;
  return `${ attr }="${ hex }"${ opacity < 1 ? ` ${ attr }-opacity="${ opacity }"` : '' }`;
}

/** Text width measured off-page: works detached and hidden alike. */
let measureContext: { font: string; measureText(t: string): { width: number } }
  | null = null;
function textWidth(text: string, font: string): number {
  if (!measureContext) {
    const canvas = typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(1, 1)
      : document.createElement('canvas');
    measureContext = canvas.getContext('2d') as any;
  }
  if (!measureContext) {
    // repli : approximation moyenne, mieux qu'un export refusé
    return text.length * 0.55 * parseFloat(font);
  }
  measureContext.font = font;
  return measureContext.measureText(text).width;
}

/** Word wrap within `width`, as KIE's label (visx `Text`) does. */
function wrap(label: string, width: number, font: string): string[] {
  const lines: string[] = [];
  for (const paragraph of label.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? line + ' ' + word : word;
      if (line && textWidth(candidate, font) > width) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** Every requirement / association id → its kind, for the edges. */
function relationKinds(definitions: any): Map<string, string> {
  const kinds = new Map<string, string>();
  for (const element of asArray(definitions.drgElement)) {
    for (const kind of [ 'informationRequirement', 'knowledgeRequirement',
      'authorityRequirement' ]) {
      for (const requirement of asArray(element[kind])) {
        if (requirement['@_id']) {
          kinds.set(String(requirement['@_id']), kind);
        }
      }
    }
  }
  for (const artifact of asArray(definitions.artifact)) {
    if (artifact.__$$element === 'association' && artifact['@_id']) {
      kinds.set(String(artifact['@_id']), 'association');
    }
  }
  return kinds;
}

function nodeShape(kind: string, b: Box, fill: string, stroke: string,
  dash: string | undefined): string {
  // KIE retracts the outline by half a stroke so it stays inside
  const sw = NODE_STROKE_WIDTH;
  const x = b.x + sw / 2;
  const y = b.y + sw / 2;
  const w = b.width - sw;
  const h = b.height - sw;
  const common = `${ fill } ${ stroke } stroke-width="${ sw }" `
    + `stroke-linejoin="round"${ dash ? ` stroke-dasharray="${ dash }"` : '' }`;
  const at = `transform="translate(${ num(x) },${ num(y) })"`;
  switch (kind) {
    case 'inputData':
      return `<rect x="${ num(x) }" y="${ num(y) }" width="${ num(w) }" `
        + `height="${ num(h) }" rx="${ num(h / 2) }" ry="${ num(h / 2) }" ${ common }/>`;
    case 'businessKnowledgeModel': {
      const bevel = 25;
      return `<polygon points="${ bevel },0 0,${ bevel } 0,${ num(h) } `
        + `${ num(w - bevel) },${ num(h) } ${ num(w) },${ num(h - bevel) } ${ num(w) },0" `
        + `${ common } ${ at }/>`;
    }
    case 'knowledgeSource': {
      const amplitude = 20;
      const hh = h - amplitude / 2;
      return `<path d="M${ num(w) },${ num(hh) } L${ num(w) },0 L0,0 L0,${ num(hh) } `
        + `Q${ num(w / 4) },${ num(hh + amplitude) } ${ num(w / 2) },${ num(hh) } `
        + `T${ num(w) },${ num(hh) } Z" ${ common } ${ at }/>`;
    }
    case 'decisionService':
      return `<rect x="${ num(x) }" y="${ num(y) }" width="${ num(w) }" `
        + `height="${ num(h) }" rx="40" ry="40" ${ common }/>`
        + `<path d="M${ num(x) },${ num(y + h / 2) } L${ num(x + w) },${ num(y + h / 2) }" `
        + `${ stroke } stroke-width="${ sw }"/>`;
    case 'group':
      return `<rect x="${ num(x) }" y="${ num(y) }" width="${ num(w) }" `
        + `height="${ num(h) }" rx="40" ry="40" ${ fill } ${ stroke } `
        + `stroke-width="${ sw }" stroke-dasharray="${ dash ?? '14 10 3 10' }"/>`;
    case 'textAnnotation':
      return `<path d="M20,0 L0,0 L0,${ num(h) } L20,${ num(h) }" fill="none" `
        + `${ stroke } stroke-width="${ sw }"${ dash
          ? ` stroke-dasharray="${ dash }"` : '' } ${ at }/>`;
    default: // decision
      return `<rect x="${ num(x) }" y="${ num(y) }" width="${ num(w) }" `
        + `height="${ num(h) }" ${ common }/>`;
  }
}

function nodeLabel(kind: string, label: string, b: Box, style: any): string {
  if (!label) {
    return '';
  }
  const size = Number(style?.['@_fontSize']) || DEFAULT_FONT_SIZE;
  const declared = style?.['@_fontFamily'];
  const family = declared
    ? `${ String(declared).replace(/[<>"&;]/g, '') }, sans-serif`
    : FONT_STACK;
  const font = `${ style?.['@_fontBold'] ? 'bold ' : '' }${ size }px ${ family }`;
  const color = paint('fill', style?.['dmndi:FontColor'], 1, '#000000');
  const lineHeight = size * LINE_HEIGHT;

  // positions de KIE (getNodeLabelPosition / DmnDiagramSvg)
  let anchor = 'middle';
  let x = b.x + b.width / 2;
  let width = b.width - 2 * LABEL_PADDING;
  let top: number; // baseline of the first line
  if (kind === 'decisionService') {
    top = b.y + LABEL_PADDING + size * 0.71;
  } else if (kind === 'textAnnotation' || kind === 'group') {
    anchor = 'start';
    x = b.x + LABEL_PADDING + TOP_LEFT_EXTRA_PADDING;
    width = b.width - 2 * (LABEL_PADDING + TOP_LEFT_EXTRA_PADDING);
    top = b.y + LABEL_PADDING + TOP_LEFT_EXTRA_PADDING + size * 0.71;
  } else {
    if (kind === 'knowledgeSource') {
      anchor = 'start';
      x = b.x + LABEL_PADDING;
    }
    top = NaN; // centred, computed once the line count is known
  }
  const wrapped = wrap(label, Math.max(width, 1), font);
  if (Number.isNaN(top)) {
    top = b.y + b.height / 2 - (wrapped.length - 1) * lineHeight / 2
      + size * 0.355;
  }
  const attrs = `font-family="${ escapeXml(family) }" font-size="${ size }"`
    + `${ style?.['@_fontBold'] ? ' font-weight="bold"' : '' }`
    + `${ style?.['@_fontItalic'] ? ' font-style="italic"' : '' }`
    + ` ${ color } text-anchor="${ anchor }"`;
  const tspans = wrapped.map((line, i) =>
    `<tspan x="${ num(x) }" y="${ num(top + i * lineHeight) }">${ escapeXml(line) }</tspan>`)
    .join('');
  return `<text ${ attrs }>${ tspans }</text>`;
}

const MARKERS = '<defs>'
  + '<marker id="urban-dmn-closed-arrow" viewBox="0 0 10 10" refX="10" refY="5" '
  + 'markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto">'
  + '<path d="M 0 0 L 10 5 L 0 10 z" fill="#000000" stroke="#000000"/></marker>'
  + '<marker id="urban-dmn-open-arrow" viewBox="0 0 10 10" refX="10" refY="5" '
  + 'markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto">'
  + '<path d="M 0,0 L 10,5 M 10,5 L 0,10" fill="none" stroke="#000000"/></marker>'
  + '<marker id="urban-dmn-closed-circle" viewBox="0 0 10 10" refX="5" refY="5" '
  + 'markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" orient="auto">'
  + '<circle cx="5" cy="5" r="5" fill="#000000" stroke="#000000"/></marker>'
  + '</defs>';

function edgePath(kind: string, points: { x: number; y: number }[]): string {
  const d = 'M ' + points.map((p) => `${ num(p.x) },${ num(p.y) }`).join(' L ');
  switch (kind) {
    case 'knowledgeRequirement':
      return `<path d="${ d }" fill="none" stroke="#000000" stroke-width="1" `
        + 'stroke-dasharray="5 5" marker-end="url(#urban-dmn-open-arrow)"/>';
    case 'authorityRequirement':
      return `<path d="${ d }" fill="none" stroke="#000000" stroke-width="1" `
        + 'stroke-dasharray="5 5" marker-end="url(#urban-dmn-closed-circle)"/>';
    case 'association':
      return `<path d="${ d }" fill="none" stroke="#000000" stroke-width="1.5" `
        + 'stroke-dasharray="1.5 10"/>';
    default: // informationRequirement
      return `<path d="${ d }" fill="none" stroke="#000000" stroke-width="1" `
        + 'marker-end="url(#urban-dmn-closed-arrow)"/>';
  }
}

function labelOf(element: any): string {
  if (element.__$$element === 'textAnnotation') {
    return String(element['@_label'] ?? element.text?.__$$text ?? '');
  }
  if (element.__$$element === 'group') {
    return String(element['@_label'] ?? element['@_name'] ?? '');
  }
  return String(element['@_name'] ?? '');
}

const ELEMENT_KINDS = new Set([ 'decision', 'inputData', 'knowledgeSource',
  'businessKnowledgeModel', 'decisionService' ]);

/** Renders the first DRD of the model as a self-contained SVG. */
export function renderDrdSvg(definitions: any, options: DrdRenderOptions,
  rasterScale = 1): DrdRender {
  const warnings: ExportWarning[] = [];
  const exported: Record<string, number> = {};
  const skipped: Record<string, number> = {};
  const bump = (bag: Record<string, number>, key: string) => {
    bag[key] = (bag[key] ?? 0) + 1;
  };

  const dmndi = definitions['dmndi:DMNDI'];
  const diagrams = asArray(dmndi?.['dmndi:DMNDiagram']);
  const diagramElements = asArray(diagrams[0]?.['dmndi:DMNDiagramElement']);
  if (diagrams.length > 1) {
    skipped.drd = diagrams.length - 1;
    warnings.push({ code: 'EXPORT_OTHER_DRDS_IGNORED',
      message: `Only the first DRD is exported; ${ diagrams.length - 1 } `
        + 'other DRD(s) left out.' });
  }
  const sharedStyles = new Map<string, any>(asArray(dmndi?.['dmndi:DMNStyle'])
    .map((s: any) => [ String(s['@_id']), s ]));

  const byId = new Map<string, any>();
  for (const element of [ ...asArray(definitions.drgElement),
    ...asArray(definitions.artifact) ]) {
    if (element['@_id']) {
      byId.set(String(element['@_id']), element);
    }
  }
  const kinds = relationKinds(definitions);

  const boxes: Box[] = [];
  const shapes: string[] = [];
  const containers: string[] = [];
  const drawn = new Set<string>();
  for (const shape of diagramElements) {
    if (shape.__$$element !== 'dmndi:DMNShape') {
      continue;
    }
    const ref = String(shape['@_dmnElementRef'] ?? '');
    const element = byId.get(ref);
    const bounds = shape['dc:Bounds'];
    if (!element || !bounds) {
      continue;
    }
    const b: Box = { x: Number(bounds['@_x']), y: Number(bounds['@_y']),
      width: Number(bounds['@_width']), height: Number(bounds['@_height']) };
    if (![ b.x, b.y, b.width, b.height ].every(Number.isFinite)) {
      continue;
    }
    const kind = String(element.__$$element);
    const style = shape['di:Style'] ?? sharedStyles.get(
      String(shape['@_sharedStyle'] ?? ''));
    const translucent = kind === 'decisionService' || kind === 'group'
      || kind === 'textAnnotation';
    const opacity = translucent ? CONTAINER_OPACITY : NODE_OPACITY;
    const fill = paint('fill', style?.['dmndi:FillColor'], opacity, '#ffffff');
    const stroke = paint('stroke', style?.['dmndi:StrokeColor'], 1, '#000000');
    const dash = DASHES[options.strokeStyles?.get(ref) ?? ''];
    const markup = `<g>${ nodeShape(kind, b, fill, stroke, dash) }`
      + `${ nodeLabel(kind, labelOf(element), b, style) }</g>`;
    // conteneurs dessous, comme dans KIE (le service englobe ses décisions)
    (kind === 'decisionService' || kind === 'group' ? containers : shapes)
      .push(markup);
    boxes.push(b);
    drawn.add(ref);
    bump(exported, ELEMENT_KINDS.has(kind) ? 'element' : 'annotation');
  }

  const edges: string[] = [];
  for (const edge of diagramElements) {
    if (edge.__$$element !== 'dmndi:DMNEdge') {
      continue;
    }
    const ref = String(edge['@_dmnElementRef'] ?? '');
    const kind = kinds.get(ref);
    const points = asArray(edge['di:waypoint'])
      .map((p: any) => ({ x: Number(p['@_x']), y: Number(p['@_y']) }))
      .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
    if (!kind || points.length < 2) {
      bump(skipped, 'relation');
      warnings.push({ code: 'EXPORT_EDGE_UNREADABLE', itemId: ref,
        message: 'An edge of the DRD has no known relation or too few points.' });
      continue;
    }
    edges.push(edgePath(kind, points));
    for (const p of points) {
      boxes.push({ x: p.x, y: p.y, width: 0, height: 0 });
    }
    bump(exported, 'relation');
  }

  for (const [ id, element ] of byId) {
    const kind = String(element.__$$element);
    if (kind !== 'association' && !drawn.has(id)) {
      bump(skipped, ELEMENT_KINDS.has(kind) ? 'element' : 'annotation');
      warnings.push({ code: 'EXPORT_NOT_IN_DIAGRAM', itemId: id,
        message: `« ${ labelOf(element) || id } » has no shape in the DRD.` });
    }
  }

  const empty = byId.size === 0;
  const margin = options.margin;
  let minX = 0; let minY = 0; let maxX: number; let maxY: number;
  let content: string;
  if (boxes.length === 0) {
    // document vide : un SVG valide qui le dit (standard, §1.2)
    maxX = 240; maxY = 60;
    content = `<text x="120" y="35" font-family="${ FONT_STACK }" font-size="14" `
      + 'fill="#6a6e73" text-anchor="middle">Empty diagram</text>';
  } else {
    minX = Math.min(...boxes.map((b) => b.x));
    minY = Math.min(...boxes.map((b) => b.y));
    maxX = Math.max(...boxes.map((b) => b.x + b.width));
    maxY = Math.max(...boxes.map((b) => b.y + b.height));
    content = MARKERS + containers.join('') + edges.join('') + shapes.join('');
  }
  const width = Math.ceil(maxX - minX + 2 * margin);
  const height = Math.ceil(maxY - minY + 2 * margin);
  const vx = minX - margin;
  const vy = minY - margin;
  const background = options.background === 'transparent' ? ''
    : `<rect x="${ num(vx) }" y="${ num(vy) }" width="${ width }" height="${ height }" `
      + `fill="${ escapeXml(options.background) }"/>`;

  // rasterScale > 1 : mêmes coordonnées (viewBox), taille intrinsèque
  // multipliée — le navigateur rastérise le vectoriel à la taille
  // finale au lieu d'agrandir des pixels
  const svg = '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<svg xmlns="http://www.w3.org/2000/svg" version="1.1" '
    + `width="${ width * rasterScale }" height="${ height * rasterScale }" `
    + `viewBox="${ num(vx) } ${ num(vy) } ${ width } ${ height }">`
    + background + content + '</svg>';

  return { svg, width, height, counts: { exported, skipped }, warnings, empty };
}
