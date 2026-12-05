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

// ── édition de la table (ticket 8e98b321)

export type Section = 'input' | 'output' | 'annotation';

/** One table edit, as the view asks it; applied by `applyTableEdit`. */
export type TableEdit =
  | { op: 'cell'; rule: number; section: Section; col: number; text: string }
  | { op: 'header'; section: Section; col: number; text: string }
  | { op: 'allowed'; section: 'input' | 'output'; col: number; text: string }
  | { op: 'addRule'; at: number }
  | { op: 'removeRule'; rule: number }
  | { op: 'moveRule'; from: number; to: number }
  | { op: 'addColumn'; section: Section; at: number }
  | { op: 'removeColumn'; section: Section; col: number }
  | { op: 'moveColumn'; section: Section; from: number; to: number }
  | { op: 'hitPolicy'; policy: string; aggregation?: string };

const entry = (value: string) => ({ '@_id': newId(), text: { __$$text: value } });
const RULE_FIELD: Record<Section, string> = {
  input: 'inputEntry', output: 'outputEntry', annotation: 'annotationEntry'
};
const COLUMNS: Record<Section, string> = { input: 'input', output: 'output', annotation: 'annotation' };

function move<T>(list: T[], from: number, to: number): boolean {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) {
    return false;
  }
  const [ item ] = list.splice(from, 1);
  list.splice(to, 0, item);
  return true;
}

/**
 * Annotations of an older file live in each rule's `description`; the
 * first annotation edit turns them into a declared annotation column
 * (DMN 1.3+), carrying the descriptions over — nothing is lost.
 */
function declareAnnotations(table: any): void {
  if (asArray(table.annotation).length) {
    return;
  }
  table.annotation = [ { '@_name': 'Annotations' } ];
  for (const rule of asArray(table.rule)) {
    rule.annotationEntry = [ { text: { __$$text: String(rule.description?.__$$text ?? '') } } ];
    delete rule.description;
  }
}

/**
 * Applies one edit to the decision table of `decisionId`. Returns
 * false — nothing written, no event — when nothing changes (same text,
 * impossible move…) or when the edit is not allowed (removing the last
 * input or output column).
 */
export function applyTableEdit(definitions: any, decisionId: string, edit: TableEdit): boolean {
  const decision = asArray(definitions.drgElement)
    .find((e: any) => e['@_id'] === decisionId && e.__$$element === 'decision');
  const table = decision?.expression;
  if (table?.__$$element !== 'decisionTable') {
    return false;
  }
  table.rule = asArray(table.rule);
  table.input = asArray(table.input);
  table.output = asArray(table.output);
  if (edit.op !== 'hitPolicy' && 'section' in edit && edit.section === 'annotation') {
    declareAnnotations(table);
  }
  switch (edit.op) {
  case 'cell': {
    const rule = table.rule[edit.rule];
    const cells = rule && asArray(rule[RULE_FIELD[edit.section]]);
    if (!cells || !cells[edit.col]) {
      return false;
    }
    if (String(cells[edit.col].text?.__$$text ?? '') === edit.text) {
      return false;
    }
    cells[edit.col].text = { __$$text: edit.text };
    rule[RULE_FIELD[edit.section]] = cells;
    return true;
  }
  case 'header': {
    const column = asArray(table[COLUMNS[edit.section]])[edit.col];
    if (!column) {
      return false;
    }
    if (edit.section === 'input') {
      if (column['@_label'] === edit.text && column.inputExpression?.text?.__$$text === edit.text) {
        return false;
      }
      // le libellé ET l'expression d'entrée : en texte libre, ils disent
      // la même chose (ce que la colonne désigne)
      column['@_label'] = edit.text;
      column.inputExpression ??= { '@_id': newId() };
      column.inputExpression.text = { __$$text: edit.text };
      return true;
    }
    if (edit.section === 'output') {
      if ((column['@_label'] ?? column['@_name']) === edit.text) {
        return false;
      }
      column['@_name'] = edit.text;
      if ('@_label' in column) {
        column['@_label'] = edit.text;
      }
      return true;
    }
    if (column['@_name'] === edit.text) {
      return false;
    }
    column['@_name'] = edit.text;
    return true;
  }
  case 'allowed': {
    const column = asArray(table[COLUMNS[edit.section]])[edit.col];
    const key = edit.section === 'input' ? 'inputValues' : 'outputValues';
    if (!column || String(column[key]?.text?.__$$text ?? '') === edit.text) {
      return false;
    }
    if (edit.text === '') {
      delete column[key];
    } else {
      column[key] = { '@_id': newId(), text: { __$$text: edit.text } };
    }
    return true;
  }
  case 'addRule': {
    const at = Math.max(0, Math.min(edit.at, table.rule.length));
    const rule: any = { '@_id': newId(),
      inputEntry: table.input.map(() => entry('-')),
      outputEntry: table.output.map(() => entry('')) };
    if (asArray(table.annotation).length) {
      rule.annotationEntry = asArray(table.annotation).map(() => ({ text: { __$$text: '' } }));
    }
    table.rule.splice(at, 0, rule);
    return true;
  }
  case 'removeRule':
    if (edit.rule < 0 || edit.rule >= table.rule.length) {
      return false;
    }
    table.rule.splice(edit.rule, 1);
    return true;
  case 'moveRule':
    return move(table.rule, edit.from, edit.to);
  case 'addColumn': {
    const columns = asArray(table[COLUMNS[edit.section]]);
    const at = Math.max(0, Math.min(edit.at, columns.length));
    const n = columns.length + 1;
    const column = edit.section === 'input'
      ? { '@_id': newId(), '@_label': 'Entrée ' + n,
        inputExpression: { '@_id': newId(), text: { __$$text: 'Entrée ' + n } } }
      : edit.section === 'output'
        ? { '@_id': newId(), '@_name': 'Sortie ' + n }
        : { '@_name': 'Annotations ' + n };
    columns.splice(at, 0, column);
    table[COLUMNS[edit.section]] = columns;
    for (const rule of table.rule) {
      const cells = asArray(rule[RULE_FIELD[edit.section]]);
      cells.splice(at, 0, edit.section === 'annotation' ? { text: { __$$text: '' } }
        : entry(edit.section === 'input' ? '-' : ''));
      rule[RULE_FIELD[edit.section]] = cells;
    }
    return true;
  }
  case 'removeColumn': {
    const columns = asArray(table[COLUMNS[edit.section]]);
    // la norme exige au moins une entrée et une sortie
    if (edit.section !== 'annotation' && columns.length <= 1) {
      return false;
    }
    if (edit.col < 0 || edit.col >= columns.length) {
      return false;
    }
    columns.splice(edit.col, 1);
    table[COLUMNS[edit.section]] = columns;
    for (const rule of table.rule) {
      const cells = asArray(rule[RULE_FIELD[edit.section]]);
      cells.splice(edit.col, 1);
      rule[RULE_FIELD[edit.section]] = cells;
    }
    return true;
  }
  case 'moveColumn': {
    const columns = asArray(table[COLUMNS[edit.section]]);
    if (!move(columns, edit.from, edit.to)) {
      return false;
    }
    table[COLUMNS[edit.section]] = columns;
    for (const rule of table.rule) {
      const cells = asArray(rule[RULE_FIELD[edit.section]]);
      move(cells, edit.from, edit.to);
      rule[RULE_FIELD[edit.section]] = cells;
    }
    return true;
  }
  case 'hitPolicy': {
    if (!HIT_POLICIES[edit.policy]) {
      return false;
    }
    const aggregation = edit.policy === 'COLLECT' && edit.aggregation
      && AGGREGATIONS[edit.aggregation] ? edit.aggregation : undefined;
    if ((table['@_hitPolicy'] ?? 'UNIQUE') === edit.policy
      && table['@_aggregation'] === aggregation) {
      return false;
    }
    table['@_hitPolicy'] = edit.policy;
    if (aggregation) {
      table['@_aggregation'] = aggregation;
    } else {
      delete table['@_aggregation'];
    }
    return true;
  }
  }
  return false;
}
