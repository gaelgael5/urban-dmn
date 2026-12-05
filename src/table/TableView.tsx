/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * The decision table of one decision, in the usual DMN layout: the
 * hit policy in the corner, input columns then output columns then
 * annotations, one numbered row per rule. Cells are free text.
 */

import * as React from 'react';

import { hitPolicyBadge, readTable } from './table.ts';

export interface TableViewProps {
  decision: any;
  readOnly: boolean;
  onClose(): void;
  onCreateTable(): void;
}

export function TableView(props: TableViewProps) {
  const { decision } = props;
  const table = React.useMemo(() => readTable(decision), [ decision ]);
  const name = String(decision?.['@_name'] ?? '');

  return (
    <div className="urban-dmn-table-view">
      <div className="urban-dmn-table-bar">
        <button type="button" className="urban-dmn-back" onClick={props.onClose}>
          ← Retour au schéma
        </button>
        <h2 className="urban-dmn-table-title">{name}</h2>
      </div>
      {table === null ? (
        <div className="urban-dmn-no-table" role="status">
          {decision?.expression
            ? <p>Cette décision porte une autre expression qu'une table de décision :
              elle est conservée telle quelle, mais ne s'affiche pas ici.</p>
            : <p>Cette décision n'a pas encore de table de décision.</p>}
          {!decision?.expression && !props.readOnly && (
            <button type="button" className="urban-dmn-create-table"
              onClick={props.onCreateTable}>Créer une table de décision</button>
          )}
        </div>
      ) : (
        <div className="urban-dmn-table-scroll">
          <table className="urban-dmn-table">
            <thead>
              <tr>
                {(() => {
                  const badge = hitPolicyBadge(table.hitPolicy, table.aggregation);
                  return (
                    <th className="urban-dmn-hit-policy" title={'Politique : ' + badge.label}
                      rowSpan={table.inputs.some((c) => c.allowed)
                        || table.outputs.some((c) => c.allowed) ? 2 : 1}>
                      {badge.letter}
                    </th>
                  );
                })()}
                {table.inputs.map((c) => (
                  <th key={'i' + c.id} className="urban-dmn-col-input">{c.label}</th>
                ))}
                {table.outputs.map((c) => (
                  <th key={'o' + c.id} className="urban-dmn-col-output">{c.label}</th>
                ))}
                {table.annotations.map((a, i) => (
                  <th key={'a' + i} className="urban-dmn-col-annotation">{a.label}</th>
                ))}
              </tr>
              {(table.inputs.some((c) => c.allowed) || table.outputs.some((c) => c.allowed)) && (
                <tr className="urban-dmn-allowed">
                  {table.inputs.map((c) => <td key={'i' + c.id}>{c.allowed}</td>)}
                  {table.outputs.map((c) => <td key={'o' + c.id}>{c.allowed}</td>)}
                  {table.annotations.map((_, i) => <td key={'a' + i} />)}
                </tr>
              )}
            </thead>
            <tbody>
              {table.rules.map((rule, n) => (
                <tr key={rule.id || n}>
                  <th className="urban-dmn-rule-number" scope="row">{n + 1}</th>
                  {table.inputs.map((c, i) => (
                    <td key={'i' + c.id} className="urban-dmn-cell urban-dmn-cell-input">
                      {rule.inputs[i] ?? ''}
                    </td>
                  ))}
                  {table.outputs.map((c, i) => (
                    <td key={'o' + c.id} className="urban-dmn-cell urban-dmn-cell-output">
                      {rule.outputs[i] ?? ''}
                    </td>
                  ))}
                  {table.annotations.map((_, i) => (
                    <td key={'a' + i} className="urban-dmn-cell urban-dmn-cell-annotation">
                      {rule.annotations[i] ?? ''}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {table.rules.length === 0 && (
            <p className="urban-dmn-no-rules">Aucune règle.</p>
          )}
        </div>
      )}
    </div>
  );
}
