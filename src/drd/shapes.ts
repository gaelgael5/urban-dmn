/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * The DRD's shapes, labels and edges as SVG markup — ONE drawing for
 * the screen (the editor's nodes and edges, src/drd/DrdView.tsx) and
 * for the exports (src/export/drd-svg.ts): what is exported is what
 * is shown, by construction rather than by keeping two drawings in
 * step.
 *
 * The shapes, default colors, label positions and edge markers were
 * taken from KIE 10.2.0 (the editor used up to 0.3.0), so that files
 * drawn then look the same now.
 */

export const NODE_STROKE_WIDTH = 1.5;
export const NODE_OPACITY = 0.9;
/** Containers and notes are nearly transparent in KIE. */
export const CONTAINER_OPACITY = 0.1;
export const DEFAULT_FONT_SIZE = 16;
const LABEL_PADDING = 10;
const TOP_LEFT_EXTRA_PADDING = 8;
const LINE_HEIGHT = 1.5;
/**
 * Generic family last (standard §5): the SVG must render the same
 * on a machine without Arial, in a browser `<img>` (PNG) included.
 */
export const FONT_STACK = 'Arial, Helvetica, sans-serif';
export const DASHES: Record<string, string> = { dashed: '8 4', dotted: '2 3' };


export interface Box { x: number; y: number; width: number; height: number }

export const asArray = (value: any): any[] =>
  value === undefined || value === null ? []
    : Array.isArray(value) ? value : [ value ];

export function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

export const num = (n: number) => String(Math.round(n * 100) / 100);

/**
 * A paint attribute: `#rrggbb` plus a separate opacity, never
 * `rgba()` — SVG 1.1 does not know it, and some readers (word
 * processors) drop the whole color (standard §5: opens alike
 * everywhere).
 */
export function paint(attr: 'fill' | 'stroke', color: any, opacity: number,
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
export function textWidth(text: string, font: string): number {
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
export function wrap(label: string, width: number, font: string): string[] {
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
export function relationKinds(definitions: any): Map<string, string> {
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

export function nodeShape(kind: string, b: Box, fill: string, stroke: string,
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

export function nodeLabel(kind: string, label: string, b: Box, style: any): string {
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

export const MARKERS = '<defs>'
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

export function edgePath(kind: string, points: { x: number; y: number }[]): string {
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

export function labelOf(element: any): string {
  if (element.__$$element === 'textAnnotation') {
    return String(element['@_label'] ?? element.text?.__$$text ?? '');
  }
  if (element.__$$element === 'group') {
    return String(element['@_label'] ?? element['@_name'] ?? '');
  }
  return String(element['@_name'] ?? '');
}
