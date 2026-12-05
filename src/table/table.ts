/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * A decision table, read from the model (the marshaller's
 * `definitions`) for display, and created when a decision has none.
 * Cells are FREE TEXT: the component describes a business, it does
 * not execute it — no FEEL validation (decision of the « Éditeur DMN
 * maison » framing, 05/12/2026). In DMN a cell is text anyway, so a
 * validation can be added later without changing the format.
 */

import { asArray } from '../drd/shapes.ts';
import { newId } from '../drd/mutations.ts';

export interface TableColumn {
  id: string;
  /** Header shown: an input's label (or its expression), an output's name. */
  label: string;
  /** Allowed values (`inputValues` / `outputValues`), free text, '' if none. */
  allowed: string;
}

export interface TableRule {
  id: string;
  inputs: string[];
  outputs: string[];
  annotations: string[];
}

export interface TableData {
  hitPolicy: string;
  aggregation?: string;
  inputs: TableColumn[];
  outputs: TableColumn[];
  /**
   * Annotation columns. A table without any (older files) shows one,
   * read from each rule's `description`: `virtual` is then true.
   */
  annotations: Array<{ label: string; virtual?: boolean }>;
  rules: TableRule[];
}

const text = (node: any): string => String(node?.text?.__$$text ?? node?.__$$text ?? '');

/** The decision table of a decision, or null when it carries none. */
export function readTable(decision: any): TableData | null {
  const table = decision?.expression;
  if (table?.__$$element !== 'decisionTable') {
    return null;
  }
  const outputs = asArray(table.output);
  const declared = asArray(table.annotation);
  return {
    hitPolicy: String(table['@_hitPolicy'] ?? 'UNIQUE'),
    aggregation: table['@_aggregation'] ? String(table['@_aggregation']) : undefined,
    inputs: asArray(table.input).map((input: any) => ({
      id: String(input['@_id'] ?? ''),
      label: String(input['@_label'] ?? text(input.inputExpression)),
      allowed: text(input.inputValues)
    })),
    outputs: outputs.map((output: any) => ({
      id: String(output['@_id'] ?? ''),
      // une sortie unique sans nom porte le nom de la décision (norme)
      label: String(output['@_label'] ?? output['@_name']
        ?? (outputs.length === 1 ? decision['@_name'] ?? '' : '')),
      allowed: text(output.outputValues)
    })),
    annotations: declared.length
      ? declared.map((a: any) => ({ label: String(a['@_name'] ?? '') }))
      : [ { label: 'Annotations', virtual: true } ],
    rules: asArray(table.rule).map((rule: any) => ({
      id: String(rule['@_id'] ?? ''),
      inputs: asArray(rule.inputEntry).map(text),
      outputs: asArray(rule.outputEntry).map(text),
      annotations: declared.length
        ? asArray(rule.annotationEntry).map(text)
        : [ text(rule.description) ]
    }))
  };
}

/** French labels of the norm's hit policies, with their usual letter. */
export const HIT_POLICIES: Record<string, { letter: string; label: string }> = {
  UNIQUE: { letter: 'U', label: 'Unique' },
  FIRST: { letter: 'F', label: 'Première' },
  PRIORITY: { letter: 'P', label: 'Priorité' },
  ANY: { letter: 'A', label: 'Quelconque' },
  COLLECT: { letter: 'C', label: 'Collecte' },
  'RULE ORDER': { letter: 'R', label: 'Ordre des règles' },
  'OUTPUT ORDER': { letter: 'O', label: 'Ordre des sorties' }
};

export const AGGREGATIONS: Record<string, { sign: string; label: string }> = {
  SUM: { sign: '+', label: 'somme' },
  MIN: { sign: '<', label: 'minimum' },
  MAX: { sign: '>', label: 'maximum' },
  COUNT: { sign: '#', label: 'nombre' }
};

/** « U », « C+ »… and its readable label. */
export function hitPolicyBadge(policy: string, aggregation?: string) {
  const p = HIT_POLICIES[policy] ?? { letter: policy.charAt(0), label: policy };
  const a = policy === 'COLLECT' && aggregation ? AGGREGATIONS[aggregation] : undefined;
  return { letter: p.letter + (a?.sign ?? ''),
    label: p.label + (a ? ' (' + a.label + ')' : '') };
}

/**
 * Gives a decision WITHOUT expression a minimal table: one input, one
 * output, one empty rule, UNIQUE. Returns false (nothing written) when
 * the decision already carries an expression — a table never replaces
 * another expression, which would be lost on save.
 */
export function createTable(definitions: any, decisionId: string): boolean {
  const decision = asArray(definitions.drgElement)
    .find((e: any) => e['@_id'] === decisionId && e.__$$element === 'decision');
  if (!decision || decision.expression) {
    return false;
  }
  decision.expression = {
    __$$element: 'decisionTable',
    '@_id': newId(),
    '@_hitPolicy': 'UNIQUE',
    input: [ { '@_id': newId(), '@_label': 'Entrée 1',
      inputExpression: { '@_id': newId(), text: { __$$text: 'Entrée 1' } } } ],
    output: [ { '@_id': newId(), '@_name': 'Sortie 1' } ],
    annotation: [ { '@_name': 'Annotations' } ],
    rule: [ { '@_id': newId(),
      inputEntry: [ { '@_id': newId(), text: { __$$text: '-' } } ],
      outputEntry: [ { '@_id': newId(), text: { __$$text: '' } } ],
      annotationEntry: [ { text: { __$$text: '' } } ] } ]
  };
  return true;
}
