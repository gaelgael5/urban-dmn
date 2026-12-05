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
import {
  asArray, type Box, CONTAINER_OPACITY, DASHES, edgePath, escapeXml, FONT_STACK,
  labelOf, MARKERS, nodeLabel, nodeShape, NODE_OPACITY, num, paint,
  relationKinds
} from '../drd/shapes.ts';

export { escapeXml };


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
