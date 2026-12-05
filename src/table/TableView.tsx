/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * The decision table of one decision, in the usual DMN layout: the
 * hit policy in the corner, input columns then output columns then
 * annotations, one numbered row per rule. Cells are FREE TEXT,
 * edited in place; every validated edit is one `TableEdit`, applied
 * by the element (one model write, one `urban-dmn-change`).
 *
 * Keyboard: arrows move between cells, Enter (or a double click)
 * edits, Enter validates, Shift+Enter starts a new line, Escape
 * cancels the typing in progress, Tab moves on.
 */

import * as React from 'react';

import {
  AGGREGATIONS, HIT_POLICIES, hitPolicyBadge, readTable,
  type Section, type TableData, type TableEdit
} from './table.ts';

export interface TableViewProps {
  decision: any;
  readOnly: boolean;
  onClose(): void;
  onCreateTable(): void;
  onEdit(edit: TableEdit): void;
}

/** A cell's place: row -1 is the header, -2 the allowed values, ≥ 0 a rule. */
interface Place { row: number; section: Section; col: number }

const samePlace = (a: Place | null, b: Place) =>
  a !== null && a.row === b.row && a.section === b.section && a.col === b.col;

/** Columns in display order: inputs, outputs, annotations. */
function columnsOf(table: TableData): Array<{ section: Section; col: number }> {
  return [
    ...table.inputs.map((_, col) => ({ section: 'input' as const, col })),
    ...table.outputs.map((_, col) => ({ section: 'output' as const, col })),
    ...table.annotations.map((_, col) => ({ section: 'annotation' as const, col }))
  ];
}

function valueAt(table: TableData, place: Place): string {
  if (place.row === -1) {
    const list = place.section === 'input' ? table.inputs
      : place.section === 'output' ? table.outputs : table.annotations;
    return list[place.col]?.label ?? '';
  }
  if (place.row === -2) {
    const list = place.section === 'input' ? table.inputs : table.outputs;
    return (list[place.col] as any)?.allowed ?? '';
  }
  const rule = table.rules[place.row];
  const list = place.section === 'input' ? rule?.inputs
    : place.section === 'output' ? rule?.outputs : rule?.annotations;
  return list?.[place.col] ?? '';
}

function editFor(place: Place, text: string): TableEdit {
  if (place.row === -1) {
    return { op: 'header', section: place.section, col: place.col, text };
  }
  if (place.row === -2) {
    return { op: 'allowed', section: place.section as 'input' | 'output', col: place.col, text };
  }
  return { op: 'cell', rule: place.row, section: place.section, col: place.col, text };
}

function CellEditor({ value, onEnd }: { value: string; onEnd(text: string | null): void }) {
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const done = React.useRef(false);
  React.useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const end = (text: string | null) => {
    if (!done.current) {
      done.current = true;
      onEnd(text);
    }
  };
  return (
    <textarea ref={ref} className="urban-dmn-cell-editor" aria-label="Contenu de la cellule"
      defaultValue={value} rows={Math.max(1, value.split('\n').length)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          end(e.currentTarget.value);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          end(null);
        }
      }}
      onBlur={(e) => end(e.currentTarget.value)} />
  );
}

export function TableView(props: TableViewProps) {
  const { decision, readOnly, onEdit } = props;
  const table = React.useMemo(() => readTable(decision), [ decision ]);
  const name = String(decision?.['@_name'] ?? '');
  const [ active, setActive ] = React.useState<Place | null>(null);
  const [ editing, setEditing ] = React.useState(false);
  const tableRef = React.useRef<HTMLTableElement>(null);

  const focusPlace = React.useCallback((place: Place) => {
    setActive(place);
    requestAnimationFrame(() => {
      tableRef.current?.querySelector<HTMLElement>(
        `[data-row="${ place.row }"][data-section="${ place.section }"][data-col="${ place.col }"]`)
        ?.focus();
    });
  }, []);

  if (table === null) {
    return (
      <div className="urban-dmn-table-view">
        <Bar name={name} onClose={props.onClose} />
        <div className="urban-dmn-no-table" role="status">
          {decision?.expression
            ? <p>Cette décision porte une autre expression qu'une table de décision :
              elle est conservée telle quelle, mais ne s'affiche pas ici.</p>
            : <p>Cette décision n'a pas encore de table de décision.</p>}
          {!decision?.expression && !readOnly && (
            <button type="button" className="urban-dmn-create-table"
              onClick={props.onCreateTable}>Créer une table de décision</button>
          )}
        </div>
      </div>
    );
  }

  const columns = columnsOf(table);
  const hasAllowed = table.inputs.some((c) => c.allowed) || table.outputs.some((c) => c.allowed);
  const badge = hitPolicyBadge(table.hitPolicy, table.aggregation);

  const commit = (place: Place, text: string | null) => {
    setEditing(false);
    if (text !== null && text !== valueAt(table, place)) {
      onEdit(editFor(place, text));
    }
    focusPlace(place);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    // la cellule d'où part la touche, lue sur elle : l'état « active »
    // peut avoir un rendu de retard sur le focus
    const from = (e.target as HTMLElement).closest?.('[data-row]') as HTMLElement | null;
    const active: Place | null = from ? { row: Number(from.dataset.row),
      section: from.dataset.section as Section, col: Number(from.dataset.col) } : null;
    if (editing || !active) {
      return;
    }
    const index = columns.findIndex((c) => c.section === active.section && c.col === active.col);
    const firstRow = hasAllowed ? -2 : -1;
    let next: Place | null = null;
    if (e.key === 'ArrowRight' && index < columns.length - 1) {
      next = { row: active.row, ...columns[index + 1] };
    } else if (e.key === 'ArrowLeft' && index > 0) {
      next = { row: active.row, ...columns[index - 1] };
    } else if (e.key === 'ArrowDown' && active.row < table.rules.length - 1) {
      next = { ...active, row: active.row === -1 ? 0 : active.row + 1 };
      if (active.row === -2) {
        next.row = -1;
      }
    } else if (e.key === 'ArrowUp' && active.row > firstRow) {
      next = { ...active, row: active.row === 0 ? -1 : active.row === -1 ? -2 : active.row - 1 };
    } else if ((e.key === 'Enter' || e.key === 'F2') && !readOnly) {
      if (active.row !== -2 || active.section !== 'annotation') {
        e.preventDefault();
        setActive(active);
        setEditing(true);
      }
      return;
    }
    if (next) {
      // pas d'annotation sur la ligne des valeurs admises
      if (next.row === -2 && next.section === 'annotation') {
        return;
      }
      e.preventDefault();
      focusPlace(next);
    }
  };

  const cell = (place: Place, className: string, Tag: 'td' | 'th' = 'td') => {
    const isEditing = editing && samePlace(active, place);
    const value = valueAt(table, place);
    return (
      <Tag key={place.section + place.col}
        className={className + (samePlace(active, place) ? ' active' : '')}
        tabIndex={0}
        data-row={place.row} data-section={place.section} data-col={place.col}
        onFocus={() => setActive(place)}
        onDoubleClick={() => {
          if (!readOnly) {
            setActive(place);
            setEditing(true);
          }
        }}>
        {isEditing ? <CellEditor value={value} onEnd={(text) => commit(place, text)} /> : value}
      </Tag>
    );
  };

  return (
    <div className="urban-dmn-table-view">
      <Bar name={name} onClose={props.onClose} />
      {!readOnly && (
        <Toolbar table={table} active={active} onEdit={onEdit} onMoved={focusPlace} />
      )}
      <div className="urban-dmn-table-scroll">
        <table ref={tableRef} className="urban-dmn-table" onKeyDown={onKeyDown}>
          <thead>
            <tr>
              <th className="urban-dmn-hit-policy" title={'Politique : ' + badge.label}
                rowSpan={hasAllowed ? 2 : 1}>{badge.letter}</th>
              {columns.map(({ section, col }) => cell({ row: -1, section, col },
                'urban-dmn-col-' + section, 'th'))}
            </tr>
            {hasAllowed && (
              <tr className="urban-dmn-allowed">
                {columns.map(({ section, col }) => section === 'annotation'
                  ? <td key={'a' + col} />
                  : cell({ row: -2, section, col }, 'urban-dmn-allowed-' + section))}
              </tr>
            )}
          </thead>
          <tbody>
            {table.rules.map((rule, row) => (
              <tr key={rule.id || row}>
                <th className="urban-dmn-rule-number" scope="row">{row + 1}</th>
                {columns.map(({ section, col }) => cell({ row, section, col },
                  'urban-dmn-cell urban-dmn-cell-' + section))}
              </tr>
            ))}
          </tbody>
        </table>
        {table.rules.length === 0 && <p className="urban-dmn-no-rules">Aucune règle.</p>}
      </div>
    </div>
  );
}

function Bar({ name, onClose }: { name: string; onClose(): void }) {
  return (
    <div className="urban-dmn-table-bar">
      <button type="button" className="urban-dmn-back" onClick={onClose}>
        ← Retour au schéma
      </button>
      <h2 className="urban-dmn-table-title">{name}</h2>
    </div>
  );
}

/**
 * Commands on the rule and the column of the active cell, and the hit
 * policy. A command that would break the table (removing the last
 * input or output column) is disabled rather than refused afterwards.
 */
function Toolbar({ table, active, onEdit, onMoved }: {
  table: TableData;
  active: Place | null;
  onEdit(edit: TableEdit): void;
  onMoved(place: Place): void;
}) {
  const rule = active && active.row >= 0 ? active.row : null;
  const column = active ? { section: active.section, col: active.col } : null;
  const count = column ? (column.section === 'input' ? table.inputs.length
    : column.section === 'output' ? table.outputs.length : table.annotations.length) : 0;
  const sectionLabel = column?.section === 'input' ? 'entrée'
    : column?.section === 'output' ? 'sortie' : 'annotation';
  const button = (label: string, action: () => void, disabled = false, className = '') => (
    <button type="button" className={className} disabled={disabled}
      onMouseDown={(e) => e.preventDefault()} // garder la cellule active
      onClick={action}>{label}</button>
  );
  return (
    <div className="urban-dmn-table-toolbar" role="toolbar" aria-label="Commandes de la table">
      <label className="urban-dmn-hit-policy-select">
        Politique
        <select value={table.hitPolicy} aria-label="Politique de résultat"
          onChange={(e) => onEdit({ op: 'hitPolicy', policy: e.target.value,
            aggregation: e.target.value === 'COLLECT' ? table.aggregation : undefined })}>
          {Object.entries(HIT_POLICIES).map(([ value, p ]) => (
            <option key={value} value={value}>{p.label} ({p.letter})</option>
          ))}
        </select>
      </label>
      {table.hitPolicy === 'COLLECT' && (
        <select value={table.aggregation ?? ''} aria-label="Agrégation"
          onChange={(e) => onEdit({ op: 'hitPolicy', policy: 'COLLECT',
            aggregation: e.target.value || undefined })}>
          <option value="">Aucune agrégation</option>
          {Object.entries(AGGREGATIONS).map(([ value, a ]) => (
            <option key={value} value={value}>{a.label} ({a.sign})</option>
          ))}
        </select>
      )}
      <span className="urban-dmn-toolbar-group" aria-label="Règles">
        {button('+ Règle', () => onEdit({ op: 'addRule',
          at: rule === null ? table.rules.length : rule + 1 }), false, 'urban-dmn-add-rule')}
        {rule !== null && (
          <>
            {button('Règle au-dessus', () => onEdit({ op: 'addRule', at: rule }))}
            {button('Monter', () => {
              onEdit({ op: 'moveRule', from: rule, to: rule - 1 });
              onMoved({ ...(active as Place), row: rule - 1 });
            }, rule === 0)}
            {button('Descendre', () => {
              onEdit({ op: 'moveRule', from: rule, to: rule + 1 });
              onMoved({ ...(active as Place), row: rule + 1 });
            }, rule >= table.rules.length - 1)}
            {button('Supprimer la règle', () => onEdit({ op: 'removeRule', rule }),
              false, 'urban-dmn-remove-rule')}
          </>
        )}
      </span>
      {column && (
        <span className="urban-dmn-toolbar-group" aria-label="Colonnes">
          {button('Colonne ' + sectionLabel + ' à gauche',
            () => onEdit({ op: 'addColumn', section: column.section, at: column.col }))}
          {button('Colonne ' + sectionLabel + ' à droite',
            () => onEdit({ op: 'addColumn', section: column.section, at: column.col + 1 }),
            false, 'urban-dmn-add-column')}
          {button('← Déplacer', () => {
            onEdit({ op: 'moveColumn', section: column.section, from: column.col, to: column.col - 1 });
            onMoved({ ...(active as Place), col: column.col - 1 });
          }, column.col === 0)}
          {button('Déplacer →', () => {
            onEdit({ op: 'moveColumn', section: column.section, from: column.col, to: column.col + 1 });
            onMoved({ ...(active as Place), col: column.col + 1 });
          }, column.col >= count - 1)}
          {button('Supprimer la colonne', () => onEdit({ op: 'removeColumn',
            section: column.section, col: column.col }),
          column.section !== 'annotation' && count <= 1, 'urban-dmn-remove-column')}
        </span>
      )}
    </div>
  );
}
