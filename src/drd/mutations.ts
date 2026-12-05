/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Changes to the model (the marshaller's `definitions`), in place —
 * the element runs them on a clone, then swaps it in. They replace
 * the KIE mutations used up to 0.3.0 (`addStandaloneNode`,
 * `renameDrgElement`).
 */

import { asArray, type Box } from './shapes.ts';

/** A new DMN id, in the form KIE and the norm's tools use. */
export function newId(): string {
  return '_' + crypto.randomUUID().toUpperCase();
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
