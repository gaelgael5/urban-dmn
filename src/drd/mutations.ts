/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Changes to the model (the marshaller's `definitions`), in place —
 * the element runs them on a clone, then swaps it in. They replace
 * the KIE mutations used up to 0.3.0 (`addStandaloneNode`,
 * `renameDrgElement`).
 */

import { anchor, center } from './diagram.ts';
import { asArray, type Box } from './shapes.ts';
import { uuid } from '../ids.ts';

/** A new DMN id, in the form KIE and the norm's tools use. */
export function newId(): string {
  return '_' + uuid().toUpperCase();
}

const DEFAULT_NAMES: Record<string, string> = {
  decision: 'Nouvelle décision',
  inputData: 'Nouvelle donnée',
  businessKnowledgeModel: 'Nouveau modèle de connaissance',
  knowledgeSource: 'Nouvelle source',
  decisionService: 'Nouveau service de décision',
  group: 'Nouveau groupe',
  textAnnotation: ''
};

/** Natures carrying a variable (their name is the variable's name). */
const WITH_VARIABLE = new Set([ 'decision', 'inputData',
  'businessKnowledgeModel', 'decisionService' ]);

/** The first DRD's element list, created (with the DMNDI) if missing. */
export function diagramElementsOf(definitions: any): any[] {
  definitions['dmndi:DMNDI'] ??= {};
  const dmndi = definitions['dmndi:DMNDI'];
  dmndi['dmndi:DMNDiagram'] = asArray(dmndi['dmndi:DMNDiagram']);
  if (dmndi['dmndi:DMNDiagram'].length === 0) {
    dmndi['dmndi:DMNDiagram'].push({ '@_id': newId(), '@_name': 'DRD' });
  }
  const diagram = dmndi['dmndi:DMNDiagram'][0];
  diagram['dmndi:DMNDiagramElement'] = asArray(diagram['dmndi:DMNDiagramElement']);
  return diagram['dmndi:DMNDiagramElement'];
}

/**
 * Adds an element of nature `kind` and its shape at `bounds`.
 * Returns the new element's id.
 */
export function addNode(definitions: any, kind: string, bounds: Box,
  name?: string): string {
  const id = newId();
  const label = name ?? DEFAULT_NAMES[kind] ?? '';
  const element: any = { __$$element: kind, '@_id': id };
  if (kind === 'textAnnotation') {
    element.text = { __$$text: label };
  } else {
    element['@_name'] = label;
  }
  if (WITH_VARIABLE.has(kind)) {
    element.variable = { '@_id': newId(), '@_name': label };
  }
  const pool = kind === 'textAnnotation' || kind === 'group'
    ? 'artifact' : 'drgElement';
  definitions[pool] = [ ...asArray(definitions[pool]), element ];
  diagramElementsOf(definitions).push({
    __$$element: 'dmndi:DMNShape',
    '@_id': newId(),
    '@_dmnElementRef': id,
    ...(kind === 'decisionService' ? { '@_isCollapsed': false } : {}),
    'dc:Bounds': { '@_x': bounds.x, '@_y': bounds.y,
      '@_width': bounds.width, '@_height': bounds.height }
  });
  return id;
}

/**
 * Renames a DRG element: its name, its variable, the label of its
 * expression — what the editor shows and the file carries. Table
 * input columns whose expression is EXACTLY the old name follow the
 * new name: they designate the element. Free-text cells are never
 * rewritten (they describe, they do not compute).
 */
export function renameElement(definitions: any, elementId: string, name: string): void {
  const element = [ ...asArray(definitions.drgElement), ...asArray(definitions.artifact) ]
    .find((e: any) => e['@_id'] === elementId);
  if (!element) {
    return;
  }
  const previous = element['@_name'];
  element['@_name'] = name;
  if (element.variable) {
    element.variable['@_name'] = name;
  }
  for (const logic of [ element.expression, element.encapsulatedLogic ]) {
    if (logic && '@_label' in logic) {
      logic['@_label'] = name;
    }
  }
  if (previous === undefined || previous === name) {
    return;
  }
  for (const decision of asArray(definitions.drgElement)) {
    const table = decision.expression;
    if (table?.__$$element !== 'decisionTable') {
      continue;
    }
    for (const input of asArray(table.input)) {
      const text = input.inputExpression?.text;
      if (text && String(text.__$$text).trim() === previous) {
        text.__$$text = name;
      }
    }
  }
}

// ── édition du schéma (ticket 7709ca24)

export type RelationKind = 'informationRequirement' | 'knowledgeRequirement'
  | 'authorityRequirement' | 'association';

/**
 * The relation a link from `source` to `target` creates, by the DMN
 * norm's rules — or null when the norm forbids it. The arrow goes
 * from what is required to what requires it (an input data → the
 * decision that uses it).
 */
export function relationFor(sourceKind: string, targetKind: string): RelationKind | null {
  if (sourceKind === 'group' || targetKind === 'group') {
    return null;
  }
  if (sourceKind === 'textAnnotation' || targetKind === 'textAnnotation') {
    return sourceKind === targetKind ? null : 'association';
  }
  switch (targetKind) {
  case 'decision':
    if (sourceKind === 'inputData' || sourceKind === 'decision') {
      return 'informationRequirement';
    }
    if (sourceKind === 'businessKnowledgeModel' || sourceKind === 'decisionService') {
      return 'knowledgeRequirement';
    }
    return sourceKind === 'knowledgeSource' ? 'authorityRequirement' : null;
  case 'businessKnowledgeModel':
    if (sourceKind === 'businessKnowledgeModel' || sourceKind === 'decisionService') {
      return 'knowledgeRequirement';
    }
    return sourceKind === 'knowledgeSource' ? 'authorityRequirement' : null;
  case 'knowledgeSource':
    return [ 'inputData', 'decision', 'knowledgeSource' ].includes(sourceKind)
      ? 'authorityRequirement' : null;
  default:
    return null;
  }
}

const allElements = (definitions: any): any[] =>
  [ ...asArray(definitions.drgElement), ...asArray(definitions.artifact) ];

const findElement = (definitions: any, id: string) =>
  allElements(definitions).find((e: any) => e['@_id'] === id);

const hrefOf = (node: any): string | undefined =>
  node?.['@_href'] ? String(node['@_href']).replace(/^.*#/, '') : undefined;

/** The sources a target element already requires, by relation kind. */
function existingRelation(definitions: any, sourceId: string, targetId: string,
  kind: RelationKind): boolean {
  if (kind === 'association') {
    return asArray(definitions.artifact).some((a: any) => a.__$$element === 'association'
      && ((hrefOf(a.sourceRef) === sourceId && hrefOf(a.targetRef) === targetId)
        || (hrefOf(a.sourceRef) === targetId && hrefOf(a.targetRef) === sourceId)));
  }
  const target = findElement(definitions, targetId);
  return asArray(target?.[kind]).some((r: any) =>
    [ r.requiredDecision, r.requiredInput, r.requiredKnowledge, r.requiredAuthority ]
      .some((ref) => hrefOf(ref) === sourceId));
}

function shapeBox(definitions: any, id: string): Box | null {
  const shape = diagramElementsOf(definitions).find((e: any) =>
    e.__$$element === 'dmndi:DMNShape'
    && String(e['@_dmnElementRef']).replace(/^.*#/, '') === id);
  const b = shape?.['dc:Bounds'];
  return b ? { x: Number(b['@_x']), y: Number(b['@_y']),
    width: Number(b['@_width']), height: Number(b['@_height']) } : null;
}

/** The two ends of a straight link between two boxes, on their borders. */
export function straightLink(source: Box, target: Box) {
  return [ anchor(source, center(target)), anchor(target, center(source)) ];
}

/**
 * Links `source` to `target` with the relation the norm gives for
 * their natures, and draws it. Returns the new relation's id, or null
 * (nothing written) when the norm forbids it or it already exists.
 */
export function connect(definitions: any, sourceId: string, targetId: string): string | null {
  const source = findElement(definitions, sourceId);
  const target = findElement(definitions, targetId);
  if (!source || !target || sourceId === targetId) {
    return null;
  }
  const kind = relationFor(source.__$$element, target.__$$element);
  if (!kind || existingRelation(definitions, sourceId, targetId, kind)) {
    return null;
  }
  const id = newId();
  const href = { '@_href': '#' + sourceId };
  if (kind === 'association') {
    definitions.artifact = [ ...asArray(definitions.artifact), {
      __$$element: 'association', '@_id': id, '@_associationDirection': 'None',
      sourceRef: href, targetRef: { '@_href': '#' + targetId }
    } ];
  } else {
    const requirement: any = { '@_id': id };
    if (kind === 'knowledgeRequirement') {
      requirement.requiredKnowledge = href;
    } else if (kind === 'authorityRequirement') {
      requirement[source.__$$element === 'knowledgeSource' ? 'requiredAuthority'
        : source.__$$element === 'decision' ? 'requiredDecision' : 'requiredInput'] = href;
    } else {
      requirement[source.__$$element === 'decision' ? 'requiredDecision' : 'requiredInput'] = href;
    }
    target[kind] = [ ...asArray(target[kind]), requirement ];
  }
  const s = shapeBox(definitions, sourceId);
  const t = shapeBox(definitions, targetId);
  if (s && t) {
    diagramElementsOf(definitions).push({
      __$$element: 'dmndi:DMNEdge', '@_id': newId(), '@_dmnElementRef': id,
      'di:waypoint': straightLink(s, t).map((p) => ({ '@_x': p.x, '@_y': p.y }))
    });
  }
  return id;
}

/** Ids of the relations whose source or target is `elementId`. */
function relationsOf(definitions: any, elementId: string): string[] {
  const out: string[] = [];
  for (const element of asArray(definitions.drgElement)) {
    for (const kind of [ 'informationRequirement', 'knowledgeRequirement', 'authorityRequirement' ]) {
      for (const r of asArray(element[kind])) {
        const sources = [ r.requiredDecision, r.requiredInput, r.requiredKnowledge,
          r.requiredAuthority ].map(hrefOf);
        if (element['@_id'] === elementId || sources.includes(elementId)) {
          out.push(String(r['@_id']));
        }
      }
    }
  }
  for (const a of asArray(definitions.artifact)) {
    if (a.__$$element === 'association'
      && (hrefOf(a.sourceRef) === elementId || hrefOf(a.targetRef) === elementId)) {
      out.push(String(a['@_id']));
    }
  }
  return out;
}

/**
 * Moves / resizes a node's shape, and keeps the links attached to it
 * attached: their end on this node is moved onto its new border
 * (intermediate waypoints are kept).
 */
export function setNodeBounds(definitions: any, elementId: string, box: Box): boolean {
  const elements = diagramElementsOf(definitions);
  const shape = elements.find((e: any) => e.__$$element === 'dmndi:DMNShape'
    && String(e['@_dmnElementRef']).replace(/^.*#/, '') === elementId);
  if (!shape) {
    return false;
  }
  const round = (n: number) => Math.round(n);
  const current = shape['dc:Bounds'] ?? {};
  if ([ [ '@_x', box.x ], [ '@_y', box.y ], [ '@_width', box.width ], [ '@_height', box.height ] ]
    .every(([ k, v ]) => Number(current[k as string]) === round(v as number))) {
    // un clic sans déplacement finit aussi par un « glisser » chez
    // React Flow : rien à écrire, aucun urban-dmn-change
    return false;
  }
  shape['dc:Bounds'] = { '@_x': round(box.x), '@_y': round(box.y),
    '@_width': round(box.width), '@_height': round(box.height) };
  const ends = endsOf(definitions);
  for (const relationId of relationsOf(definitions, elementId)) {
    const edge = elements.find((e: any) => e.__$$element === 'dmndi:DMNEdge'
      && String(e['@_dmnElementRef']).replace(/^.*#/, '') === relationId);
    const end = ends.get(relationId);
    if (!edge || !end) {
      continue;
    }
    const s = shapeBox(definitions, end.source);
    const t = shapeBox(definitions, end.target);
    if (!s || !t) {
      continue;
    }
    const points = asArray(edge['di:waypoint'])
      .map((p: any) => ({ x: Number(p['@_x']), y: Number(p['@_y']) }));
    edge['di:waypoint'] = reanchor(points, s, t)
      .map((p) => ({ '@_x': round(p.x), '@_y': round(p.y) }));
  }
  return true;
}

/** Source and target of every relation. */
function endsOf(definitions: any): Map<string, { source: string; target: string }> {
  const out = new Map<string, { source: string; target: string }>();
  for (const element of asArray(definitions.drgElement)) {
    for (const kind of [ 'informationRequirement', 'knowledgeRequirement', 'authorityRequirement' ]) {
      for (const r of asArray(element[kind])) {
        const source = [ r.requiredDecision, r.requiredInput, r.requiredKnowledge,
          r.requiredAuthority ].map(hrefOf).find(Boolean);
        if (source) {
          out.set(String(r['@_id']), { source, target: String(element['@_id']) });
        }
      }
    }
  }
  for (const a of asArray(definitions.artifact)) {
    const source = hrefOf(a.sourceRef);
    const target = hrefOf(a.targetRef);
    if (a.__$$element === 'association' && source && target) {
      out.set(String(a['@_id']), { source, target });
    }
  }
  return out;
}

/**
 * The link's ends put back on the borders of its two boxes, aimed at
 * the neighbouring waypoint (or at the other box for a straight link).
 */
export function reanchor(points: Array<{ x: number; y: number }>, source: Box, target: Box) {
  if (points.length <= 2) {
    return straightLink(source, target);
  }
  const inner = points.slice(1, -1);
  return [ anchor(source, inner[0]), ...inner, anchor(target, inner[inner.length - 1]) ];
}

/**
 * Deletes nodes (their elements, shapes, and every link touching
 * them) and links (the relation and its edge).
 */
export function deleteItems(definitions: any, nodeIds: string[], relationIds: string[]): void {
  const doomedRelations = new Set(relationIds);
  for (const id of nodeIds) {
    for (const r of relationsOf(definitions, id)) {
      doomedRelations.add(r);
    }
  }
  const doomedNodes = new Set(nodeIds);
  for (const element of asArray(definitions.drgElement)) {
    for (const kind of [ 'informationRequirement', 'knowledgeRequirement', 'authorityRequirement' ]) {
      if (element[kind]) {
        element[kind] = asArray(element[kind]).filter((r: any) => !doomedRelations.has(String(r['@_id'])));
        if (element[kind].length === 0) {
          delete element[kind];
        }
      }
    }
  }
  definitions.drgElement = asArray(definitions.drgElement)
    .filter((e: any) => !doomedNodes.has(String(e['@_id'])));
  definitions.artifact = asArray(definitions.artifact).filter((a: any) =>
    !doomedNodes.has(String(a['@_id'])) && !doomedRelations.has(String(a['@_id'])));
  for (const pool of [ 'drgElement', 'artifact' ]) {
    if (definitions[pool].length === 0) {
      delete definitions[pool];
    }
  }
  const dmndi = definitions['dmndi:DMNDI'];
  for (const diagram of asArray(dmndi?.['dmndi:DMNDiagram'])) {
    diagram['dmndi:DMNDiagramElement'] = asArray(diagram['dmndi:DMNDiagramElement'])
      .filter((e: any) => {
        const ref = String(e['@_dmnElementRef'] ?? '').replace(/^.*#/, '');
        return !doomedNodes.has(ref) && !doomedRelations.has(ref);
      });
  }
}

/**
 * Writes the positions the view proposed for a file without diagram
 * (`readDiagram(...).generated`) as DMNDI shapes. Called before the
 * first edit of such a file: from then on, what the user moves is in
 * the file, and the other nodes stay where they were shown.
 */
export function materialize(definitions: any, nodes: Array<{ id: string } & Box>): void {
  const elements = diagramElementsOf(definitions);
  for (const node of nodes) {
    elements.push({
      __$$element: 'dmndi:DMNShape', '@_id': newId(), '@_dmnElementRef': node.id,
      'dc:Bounds': { '@_x': node.x, '@_y': node.y,
        '@_width': node.width, '@_height': node.height }
    });
  }
}
