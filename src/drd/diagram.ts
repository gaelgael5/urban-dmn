/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * What the DRD view displays, read from the model (the marshaller's
 * `definitions`): one node per DMNDI shape, one edge per DMNDI edge
 * whose relation is known. Pure — no DOM, no React — so that it can be
 * tested and reused alike.
 */

import { asArray, labelOf, type Box } from './shapes.ts';

export interface DrdNode extends Box {
  /** Id of the DMN element (drgElement or artifact). */
  id: string;
  /** DMN nature: decision, inputData, businessKnowledgeModel… */
  kind: string;
  label: string;
  /** The shape's DMNDI style (colors, font), if any. */
  style: any;
}

export interface DrdEdge {
  /** Id of the relation (requirement or association). */
  id: string;
  kind: 'informationRequirement' | 'knowledgeRequirement'
    | 'authorityRequirement' | 'association';
  source: string;
  target: string;
  points: Array<{ x: number; y: number }>;
}

export interface DrdData {
  nodes: DrdNode[];
  edges: DrdEdge[];
  /**
   * True when the positions were computed by the component because
   * the file has no diagram (no DMNDI shape for its elements). They
   * are a VIEW only: nothing is written into the model by opening.
   */
  generated: boolean;
}

const DRG_KINDS = new Set([ 'decision', 'inputData', 'businessKnowledgeModel',
  'knowledgeSource', 'decisionService' ]);

const hrefId = (node: any): string | undefined => {
  const href = node?.['@_href'];
  return href ? String(href).replace(/^.*#/, '') : undefined;
};

/** Every relation of the model: kind, source, target. */
function relations(definitions: any): Map<string, Omit<DrdEdge, 'points'>> {
  const out = new Map<string, Omit<DrdEdge, 'points'>>();
  for (const element of asArray(definitions.drgElement)) {
    const target = String(element['@_id']);
    const add = (kind: DrdEdge['kind'], requirement: any, source?: string) => {
      if (requirement['@_id'] && source) {
        out.set(String(requirement['@_id']),
          { id: String(requirement['@_id']), kind, source, target });
      }
    };
    for (const r of asArray(element.informationRequirement)) {
      add('informationRequirement', r, hrefId(r.requiredDecision) ?? hrefId(r.requiredInput));
    }
    for (const r of asArray(element.knowledgeRequirement)) {
      add('knowledgeRequirement', r, hrefId(r.requiredKnowledge));
    }
    for (const r of asArray(element.authorityRequirement)) {
      add('authorityRequirement', r, hrefId(r.requiredDecision)
        ?? hrefId(r.requiredInput) ?? hrefId(r.requiredAuthority));
    }
  }
  for (const artifact of asArray(definitions.artifact)) {
    if (artifact.__$$element === 'association' && artifact['@_id']) {
      const source = hrefId(artifact.sourceRef);
      const target = hrefId(artifact.targetRef);
      if (source && target) {
        out.set(String(artifact['@_id']), { id: String(artifact['@_id']),
          kind: 'association', source, target });
      }
    }
  }
  return out;
}

const NODE_SIZE: Record<string, { width: number; height: number }> = {
  decisionService: { width: 320, height: 320 },
  group: { width: 320, height: 320 },
  textAnnotation: { width: 200, height: 60 }
};
export const DEFAULT_NODE_SIZE = { width: 160, height: 80 };
export const nodeSizeOf = (kind: string) => NODE_SIZE[kind] ?? DEFAULT_NODE_SIZE;

/**
 * Positions for a file without a diagram: layers by dependency depth
 * (what a decision requires sits below it), left to right in model
 * order. Deliberately simple — the alternative, showing nothing, left
 * the user with an empty screen and a file they could not edit.
 */
function layout(definitions: any): DrdNode[] {
  const elements = [ ...asArray(definitions.drgElement)
    .filter((e: any) => DRG_KINDS.has(e.__$$element)),
  ...asArray(definitions.artifact)
    .filter((a: any) => a.__$$element === 'textAnnotation') ];
  const rels = [ ...relations(definitions).values() ]
    .filter((r) => r.kind !== 'association');
  const level = new Map<string, number>();
  const depth = (id: string, seen: Set<string>): number => {
    if (level.has(id)) {
      return level.get(id) as number;
    }
    if (seen.has(id)) {
      return 0; // cycle : on coupe plutôt que de boucler
    }
    seen.add(id);
    const below = rels.filter((r) => r.target === id)
      .map((r) => depth(r.source, seen) + 1);
    const value = below.length ? Math.max(...below) : 0;
    level.set(id, value);
    return value;
  };
  for (const e of elements) {
    depth(String(e['@_id']), new Set());
  }
  const top = Math.max(0, ...level.values());
  const used = new Map<number, number>();
  return elements.map((element: any) => {
    const id = String(element['@_id']);
    const row = top - (level.get(id) ?? 0);
    const column = used.get(row) ?? 0;
    used.set(row, column + 1);
    const size = nodeSizeOf(element.__$$element);
    return { id, kind: String(element.__$$element), label: labelOf(element),
      style: undefined, x: 40 + column * 220, y: 40 + row * 160,
      width: size.width === 320 ? 240 : size.width,
      height: size.height === 320 ? 120 : size.height };
  });
}

/** Center of a node's border on the side facing `toward`. */
export function anchor(node: Box, toward: { x: number; y: number }) {
  const cx = node.x + node.width / 2;
  const cy = node.y + node.height / 2;
  const dx = toward.x - cx;
  const dy = toward.y - cy;
  if (dx === 0 && dy === 0) {
    return { x: cx, y: cy };
  }
  const scale = Math.min(
    dx === 0 ? Infinity : node.width / 2 / Math.abs(dx),
    dy === 0 ? Infinity : node.height / 2 / Math.abs(dy));
  return { x: cx + dx * scale, y: cy + dy * scale };
}

export const center = (b: Box) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

/** The first DRD of the model, ready to display. */
export function readDiagram(definitions: any): DrdData {
  const byId = new Map<string, any>();
  for (const element of [ ...asArray(definitions.drgElement),
    ...asArray(definitions.artifact) ]) {
    if (element['@_id']) {
      byId.set(String(element['@_id']), element);
    }
  }
  const dmndi = definitions['dmndi:DMNDI'];
  const sharedStyles = new Map<string, any>(asArray(dmndi?.['dmndi:DMNStyle'])
    .map((s: any) => [ String(s['@_id']), s ]));
  const diagramElements = asArray(asArray(dmndi?.['dmndi:DMNDiagram'])[0]
    ?.['dmndi:DMNDiagramElement']);

  const nodes: DrdNode[] = [];
  for (const shape of diagramElements) {
    if (shape.__$$element !== 'dmndi:DMNShape') {
      continue;
    }
    const id = String(shape['@_dmnElementRef'] ?? '').replace(/^.*#/, '');
    const element = byId.get(id);
    const bounds = shape['dc:Bounds'];
    if (!element || !bounds) {
      continue;
    }
    const box = { x: Number(bounds['@_x']), y: Number(bounds['@_y']),
      width: Number(bounds['@_width']), height: Number(bounds['@_height']) };
    if (![ box.x, box.y, box.width, box.height ].every(Number.isFinite)) {
      continue;
    }
    nodes.push({ id, kind: String(element.__$$element), label: labelOf(element),
      style: shape['di:Style'] ?? sharedStyles.get(String(shape['@_sharedStyle'] ?? '')),
      ...box });
  }

  const drawable = [ ...byId.values() ].some((e) =>
    DRG_KINDS.has(e.__$$element) || e.__$$element === 'textAnnotation');
  const generated = nodes.length === 0 && drawable;
  const shown = generated ? layout(definitions) : nodes;
  const nodeById = new Map(shown.map((n) => [ n.id, n ]));

  const rels = relations(definitions);
  const edges: DrdEdge[] = [];
  const drawnEdges = new Set<string>();
  for (const edge of diagramElements) {
    if (edge.__$$element !== 'dmndi:DMNEdge') {
      continue;
    }
    const rel = rels.get(String(edge['@_dmnElementRef'] ?? '').replace(/^.*#/, ''));
    const points = asArray(edge['di:waypoint'])
      .map((p: any) => ({ x: Number(p['@_x']), y: Number(p['@_y']) }))
      .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
    if (rel && points.length >= 2 && nodeById.has(rel.source) && nodeById.has(rel.target)) {
      edges.push({ ...rel, points });
      drawnEdges.add(rel.id);
    }
  }
  if (generated) {
    // pas de DMNDI : des liens droits entre les nœuds calculés
    for (const rel of rels.values()) {
      const s = nodeById.get(rel.source);
      const t = nodeById.get(rel.target);
      if (s && t && !drawnEdges.has(rel.id)) {
        edges.push({ ...rel, points: [ anchor(s, center(t)), anchor(t, center(s)) ] });
      }
    }
  }
  return { nodes: shown, edges, generated };
}
