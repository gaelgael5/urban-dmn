/**
 * The stylesheet adopted by the shadow root of `<urban-dmn>`: React
 * Flow's own sheet (inlined) and the component's layout and theme.
 * Self-contained — nothing to fetch, nothing outside the shadow root
 * (the editor up to 0.3.0, Apache KIE, needed its PatternFly CSS
 * fetched, rewritten and partly re-emitted on `document`).
 */

import reactFlowCss from 'reactflow/dist/style.css?inline';

/**
 * Theme and layout of the component itself, React Flow's own sheet
 * included (inlined: nothing to fetch, nothing outside the shadow
 * root). Every color and font goes through the `--urban-dmn-*`
 * variables, with neutral fallbacks.
 */
const THEME_CSS = reactFlowCss + `
:host {
  display: block;
  height: 100%;
  min-height: 400px;
  position: relative;
  font-family: var(--urban-dmn-font-family, Arial, Helvetica, sans-serif);
  color: var(--urban-dmn-text, #151515);
  background: var(--urban-dmn-background, #ffffff);
}

.urban-dmn-container {
  width: 100%;
  height: 100%;
  background: var(--urban-dmn-background, #ffffff);
  /* re-set inherited properties: the host page's own rules (even
   * \`* { ... !important }\`) apply to the <urban-dmn> element and
   * would otherwise inherit into the shadow tree */
  font-family: var(--urban-dmn-font-family, Arial, Helvetica, sans-serif);
  color: var(--urban-dmn-text, #151515);
  font-size: 16px;
  line-height: 1.5;
}

.urban-dmn-editor-layer,
.urban-dmn-drd {
  position: relative;
  z-index: 0;
  width: 100%;
  height: 100%;
}

.urban-dmn-editor-layer[hidden] { display: none; }

/* The DRD surface. */
.urban-dmn-drd .react-flow,
.urban-dmn-drd .react-flow__pane {
  background: var(--urban-dmn-background, #ffffff);
}

.urban-dmn-markers {
  position: absolute;
  width: 0;
  height: 0;
  overflow: hidden;
}

/* Nodes are drawn by their SVG; React Flow's default node frame is
 * not wanted. */
.urban-dmn-drd .react-flow__node-dmn {
  padding: 0;
  border: none;
  background: transparent;
}

.urban-dmn-drd .react-flow__node-dmn.selected .urban-dmn-node-svg {
  outline: 2px solid var(--urban-dmn-accent, #0066cc);
  outline-offset: 3px;
}

/* React Flow needs handles to draw an edge; ours follow the DMNDI
 * waypoints. The target handle is an invisible point at the node's
 * center (a link dropped anywhere on the node reaches it through the
 * connection radius); the source handle is the dot to drag a link
 * from, shown on hover or selection. */
.urban-dmn-drd .urban-dmn-handle-target {
  top: 50%;
  left: 50%;
  width: 1px;
  height: 1px;
  min-width: 0;
  min-height: 0;
  border: none;
  background: transparent;
  pointer-events: none;
}

.urban-dmn-drd .urban-dmn-handle-source {
  width: 12px;
  height: 12px;
  right: -6px;
  border: 2px solid var(--urban-dmn-surface, #ffffff);
  background: var(--urban-dmn-accent, #0066cc);
  opacity: 0;
  transition: opacity 0.1s;
}

.urban-dmn-drd .react-flow__node:hover .urban-dmn-handle-source,
.urban-dmn-drd .react-flow__node.selected .urban-dmn-handle-source {
  opacity: 1;
}

.urban-dmn-drd .urban-dmn-resize-handle {
  width: 8px;
  height: 8px;
  border-radius: 1px;
  background: var(--urban-dmn-surface, #ffffff);
  border: 1px solid var(--urban-dmn-accent, #0066cc);
}

.urban-dmn-drd .urban-dmn-resize-line {
  border-color: transparent;
}

.urban-dmn-drd .urban-dmn-edge.selected path {
  stroke: var(--urban-dmn-accent, #0066cc);
}

.urban-dmn-name-editor {
  position: absolute;
  inset: 6px;
  resize: none;
  font: 16px/1.5 var(--urban-dmn-font-family, Arial, Helvetica, sans-serif);
  text-align: center;
  border: 1px solid var(--urban-dmn-accent, #0066cc);
  border-radius: 2px;
  background: var(--urban-dmn-surface, #ffffff);
  color: var(--urban-dmn-text, #151515);
  padding: 4px;
  box-sizing: border-box;
}

.urban-dmn-flow {
  width: 100%;
  height: 100%;
}

.urban-dmn-palette {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 4px;
  background: var(--urban-dmn-surface, #ffffff);
  border: 1px solid var(--urban-dmn-border, #d2d2d2);
  border-radius: 4px;
}

.urban-dmn-palette-item {
  display: grid;
  place-items: center;
  width: 36px;
  height: 30px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  cursor: grab;
}

/* l'icône est un nœud réduit 5 fois : trait épaissi d'autant */
.urban-dmn-palette-item svg * {
  stroke-width: 8;
}

.urban-dmn-palette-item:hover {
  border-color: var(--urban-dmn-accent, #0066cc);
}

.urban-dmn-commands button {
  font: 13px/1.4 var(--urban-dmn-font-family, Arial, Helvetica, sans-serif);
  padding: 4px 10px;
  border: 1px solid var(--urban-dmn-border, #d2d2d2);
  border-radius: 4px;
  background: var(--urban-dmn-surface, #ffffff);
  color: var(--urban-dmn-text, #151515);
  cursor: pointer;
}

.urban-dmn-controls {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.urban-dmn-controls button {
  width: 28px;
  height: 28px;
  font: 16px/1 var(--urban-dmn-font-family, Arial, Helvetica, sans-serif);
  border: 1px solid var(--urban-dmn-border, #d2d2d2);
  border-radius: 4px;
  background: var(--urban-dmn-surface, #ffffff);
  color: var(--urban-dmn-text, #151515);
  cursor: pointer;
}

.urban-dmn-controls button:hover {
  border-color: var(--urban-dmn-accent, #0066cc);
}

.urban-dmn-empty,
.urban-dmn-generated {
  font-size: 13px;
  color: var(--urban-dmn-text, #6a6e73);
  background: var(--urban-dmn-surface, #ffffff);
  border: 1px solid var(--urban-dmn-border, #d2d2d2);
  border-radius: 4px;
  padding: 4px 10px;
}

.urban-dmn-table-view {
  display: flex;
  flex-direction: column;
  height: 100%;
  box-sizing: border-box;
  padding: 12px 16px;
  gap: 12px;
}

.urban-dmn-table-bar {
  display: flex;
  align-items: center;
  gap: 16px;
}

.urban-dmn-table-title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}

.urban-dmn-table-scroll {
  overflow: auto;
  flex: 1;
}

.urban-dmn-table {
  border-collapse: collapse;
  font-size: 14px;
  background: var(--urban-dmn-surface, #ffffff);
}

.urban-dmn-table th,
.urban-dmn-table td {
  border: 1px solid var(--urban-dmn-border, #d2d2d2);
  padding: 6px 10px;
  text-align: left;
  vertical-align: top;
  white-space: pre-wrap;
  min-width: 80px;
}

.urban-dmn-table thead th {
  font-weight: 600;
}

.urban-dmn-table .urban-dmn-col-input { background: #eef4fb; }
.urban-dmn-table .urban-dmn-col-output { background: #f0f7ee; }
.urban-dmn-table .urban-dmn-col-annotation { background: #f6f6f6; }
.urban-dmn-table .urban-dmn-allowed td { font-size: 12px; color: #6a6e73; }

.urban-dmn-table .urban-dmn-hit-policy,
.urban-dmn-table .urban-dmn-rule-number {
  min-width: 32px;
  text-align: center;
  color: var(--urban-dmn-text, #151515);
  background: var(--urban-dmn-background, #ffffff);
}

.urban-dmn-no-table p { margin: 0 0 12px; }

.urban-dmn-table td:focus,
.urban-dmn-table th[tabindex]:focus {
  outline: 2px solid var(--urban-dmn-accent, #0066cc);
  outline-offset: -2px;
}

.urban-dmn-cell-editor {
  width: 100%;
  min-width: 120px;
  box-sizing: border-box;
  font: inherit;
  resize: vertical;
  border: none;
  outline: none;
  background: transparent;
  color: inherit;
  padding: 0;
}

.urban-dmn-table-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 14px;
  font-size: 13px;
}

.urban-dmn-toolbar-group {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
}

.urban-dmn-table-toolbar button,
.urban-dmn-table-toolbar select {
  font: inherit;
  font-size: 13px;
  padding: 3px 8px;
  border: 1px solid var(--urban-dmn-border, #d2d2d2);
  border-radius: 4px;
  background: var(--urban-dmn-surface, #ffffff);
  color: var(--urban-dmn-text, #151515);
}

.urban-dmn-table-toolbar button:disabled {
  opacity: 0.45;
}

.urban-dmn-hit-policy-select {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.urban-dmn-table-view button {
  font: inherit;
  font-size: 13px;
  padding: 4px 10px;
  border: 1px solid var(--urban-dmn-border, #d2d2d2);
  border-radius: 4px;
  background: var(--urban-dmn-surface, #ffffff);
  color: var(--urban-dmn-text, #151515);
  cursor: pointer;
}

/* La commande « Rattacher » (délégué attach de l'hôte) : visible
 * dès qu'un élément rattachable est sélectionné, sans menu caché,
 * insensible au pan/zoom du schéma, au-dessus de la couche du
 * schéma (z-index 1 > 0). */
/* Annuler / rétablir : en bas à gauche, au-dessus du schéma comme de
 * la table ; la commande « Rattacher » se range à sa droite. */
.urban-dmn-history {
  position: absolute;
  left: 12px;
  bottom: 12px;
  z-index: 1;
  display: flex;
  gap: 4px;
}

.urban-dmn-history button {
  width: 32px;
  height: 30px;
  font: 18px/1 var(--urban-dmn-font-family, Arial, Helvetica, sans-serif);
  border: 1px solid var(--urban-dmn-border, #d2d2d2);
  border-radius: 4px;
  background: var(--urban-dmn-surface, #ffffff);
  color: var(--urban-dmn-text, #151515);
  cursor: pointer;
}

.urban-dmn-history button:disabled {
  opacity: 0.4;
  cursor: default;
}

.urban-dmn-attach-bar {
  position: absolute;
  left: 96px;
  bottom: 12px;
  z-index: 1;
}

.urban-dmn-attach-bar button {
  font: 13px/1.4 var(--urban-dmn-font-family, Arial, Helvetica, sans-serif);
  padding: 6px 12px;
  border: 1px solid var(--urban-dmn-accent, #0066cc);
  border-radius: 4px;
  background: var(--urban-dmn-surface, #ffffff);
  color: var(--urban-dmn-accent, #0066cc);
  cursor: pointer;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.15);
}

.urban-dmn-attach-bar button:hover {
  background: var(--urban-dmn-accent, #0066cc);
  color: var(--urban-dmn-surface, #ffffff);
}

.urban-dmn-message {
  font-family: inherit;
  padding: 1rem;
  color: var(--urban-dmn-text, #6a6e73);
}

.urban-dmn-error {
  font-family: inherit;
  padding: 1rem;
  color: #c9190b;
  border: 1px solid #c9190b;
  border-radius: 4px;
  margin: 1rem;
}
`;

let themeSheet: CSSStyleSheet | null = null;

/** The component's own sheet (layout, theme mapping), shared. */
export function componentStyleSheet(): CSSStyleSheet {
  if (!themeSheet) {
    themeSheet = new CSSStyleSheet();
    themeSheet.replaceSync(THEME_CSS);
  }
  return themeSheet;
}
