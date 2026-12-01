/**
 * Every place where the component leans on Apache KIE INTERNALS —
 * things KIE does not promise to keep across versions. They are
 * gathered here so that `test/browser/kie-sentinels.spec.js` can
 * guard each of them by name: a KIE upgrade that breaks one makes a
 * sentinel fail with a message saying what to repair, instead of the
 * component degrading silently.
 *
 * Adding a new dependency on a KIE internal? Put it here AND give it
 * a sentinel.
 */

/**
 * KIE exposes no "back to diagram" API: `closeDecisionTable` clicks
 * the editor's own « Back to Diagram » control, found by this class
 * (see docs/faisabilite.md).
 */
export const BACK_TO_DIAGRAM_SELECTOR =
  '.kie-dmn-editor--boxed-expression-back';

/**
 * The diagram selection is read on the reactflow nodes (`selected`
 * class, `data-id="#<element id>"`): the only stable observation
 * point without modifying KIE.
 */
export const SELECTED_NODE_SELECTOR = '.react-flow__node.selected';

/**
 * `hide-properties-panel` hides these two pieces of the editor (the
 * toggle button and the drawer panel).
 */
export const PROPERTIES_PANEL_SELECTORS = [
  '.kie-dmn-editor--properties-panel-toggle-button',
  '.pf-v5-c-drawer__panel'
] as const;

/**
 * PatternFly floating elements portaled to `document.body`, outside
 * the shadow root: they are styled and themed by a document-level
 * sheet keyed on these classes (styles.ts). PatternFly's major
 * version is IN the class name — a PatternFly 6 KIE renames them all.
 */
export const PORTAL_ROOT_CLASSES = [
  'pf-v5-c-popover',
  'pf-v5-c-tooltip',
  'pf-v5-c-menu',
  'pf-v5-c-backdrop',
  'pf-v5-c-dropdown__menu'
] as const;

/**
 * Deep imports (`dist/…`): KIE packages publish no `exports` map, so
 * these paths are file layout, not API. The component imports them
 * statically; the sentinel re-imports each one and checks the names
 * the component uses.
 */
export const KIE_DEEP_IMPORTS = {
  '@kie-tools/dmn-editor/dist/DmnEditor': [ 'DmnEditor' ],
  '@kie-tools/dmn-editor/dist/mutations/addStandaloneNode':
    [ 'addStandaloneNode' ],
  '@kie-tools/dmn-editor/dist/diagram/nodes/NodeTypes': [ 'NODE_TYPES' ],
  '@kie-tools/dmn-marshaller/dist/normalization/normalize': [ 'normalize' ]
} as const;
